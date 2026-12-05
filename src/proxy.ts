import { NextResponse, type NextRequest } from "next/server";
import { pocketbase } from "@/lib/pb/server";
import { isLive, RENEW_BEFORE_SECONDS, SESSION_COOKIE, sessionCookie, tokenPayload } from "@/lib/pb/session";

const PUBLIC_PATHS = ["/login", "/auth/"];

/**
 * Keeps signed-out people on /login and renews the session token while it's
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
  const { pathname, search } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p));

  let response: NextResponse;
  if (!signedIn && !isPublic) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname + search);
    response = NextResponse.redirect(login);
  } else if (signedIn && pathname === "/login") {
    response = NextResponse.redirect(new URL("/tareas", request.url));
  } else {
    response = NextResponse.next({ request });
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
