import { NextResponse, type NextRequest } from "next/server";
import { ACTIVE_GROUP_COOKIE, activeGroupCookie, groupInPath } from "@/lib/group-path";
import { pocketbase } from "@/lib/pb/server";
import { isLive, RENEW_BEFORE_SECONDS, SESSION_COOKIE, sessionCookie, tokenPayload } from "@/lib/pb/session";

// The tabs' addresses before they hung from a group (/<group>/tareas…).
const OLD_TABS = new Set(["/tareas", "/timeline", "/resumen", "/grupo"]);

// Open without an account: the welcome page, creating a group, the join link and device codes.
// The Claude connector: OAuth discovery and endpoints, and /api/mcp (its own Bearer token).
const PUBLIC_PATHS = ["/bienvenida", "/grupos/nuevo", "/unirse/", "/dispositivo/", "/auth/", "/.well-known/", "/oauth/", "/api/mcp"];

/**
 * Sends signed-out people to /bienvenida and renews the session token while it's
 * being used (it lasts 30 days; renewed when less than 20 are left). The token
 * is only read here; PocketBase checks it on every data request.
 */
export async function proxy(request: NextRequest) {
  let token = request.cookies.get(SESSION_COOKIE)?.value;
  let payload = tokenPayload(token);
  let renewed: string | null = null;

  if (token && isLive(payload) && payload.exp - Date.now() / 1000 < RENEW_BEFORE_SECONDS) {
    try {
      const pb = pocketbase(token);
      await pb.collection("users").authRefresh({ fields: "id" });
      renewed = pb.authStore.token;
      token = renewed;
      payload = tokenPayload(renewed);
      request.cookies.set(SESSION_COOKIE, renewed);
    } catch (error) {
      // Rejected (account gone, token revoked): signed out. Network trouble or
      // rate limiting (429): keep going with the current token.
      const status = (error as { status?: number }).status ?? 0;
      if (status === 401 || status === 403 || status === 404) payload = null;
    }
  }

  const signedIn = isLive(payload);
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p));

  let response: NextResponse;
  if (pathname === "/login" || pathname.startsWith("/empezar")) {
    // Old addresses: the email login and the code form are gone.
    const code = request.nextUrl.searchParams.get("codigo");
    const to = code ? `/unirse/${encodeURIComponent(code)}` : signedIn ? "/grupos" : "/bienvenida";
    response = NextResponse.redirect(new URL(to, request.url));
  } else if (signedIn && OLD_TABS.has(pathname)) {
    // Before groups had their own URLs: /tareas, /timeline… (an app installed
    // back then still opens /tareas). Same tab in the last group, keeping
    // ?tarea=… and the like; without one, the app's start.
    const last = request.cookies.get(ACTIVE_GROUP_COOKIE)?.value ?? "";
    const to = groupInPath(`/${last}`) ? `/${last}${pathname}${request.nextUrl.search}` : "/";
    response = NextResponse.redirect(new URL(to, request.url));
  } else if (signedIn && pathname === "/" && groupInPath(`/${request.cookies.get(ACTIVE_GROUP_COOKIE)?.value ?? ""}`)) {
    // The app opens in the last group opened (the group page checks it's still mine).
    response = NextResponse.redirect(new URL(`/${request.cookies.get(ACTIVE_GROUP_COOKIE)!.value}/tareas`, request.url));
  } else if (!signedIn && !isPublic) {
    response = NextResponse.redirect(new URL("/bienvenida", request.url));
  } else if (signedIn && pathname === "/bienvenida") {
    response = NextResponse.redirect(new URL("/", request.url));
  } else {
    response = NextResponse.next({ request });
  }

  // Remember the last group opened: the app opens there from its icon (/).
  const group = signedIn ? groupInPath(pathname) : null;
  if (group && request.cookies.get(activeGroupCookie(group).name)?.value !== group) {
    response.cookies.set(activeGroupCookie(group));
  }

  if (renewed && signedIn) response.cookies.set(sessionCookie(renewed));
  if (!signedIn && token) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  // Everything except Next internals, the manifest, the service worker, the cron
  // endpoint (it has its own secret) and static brand/icon files.
  matcher: [
    "/((?!_next/static|_next/image|manifest.webmanifest|sw.js|offline|api/cron|favicon|icon-|apple-touch-icon|brand/).*)",
  ],
};
