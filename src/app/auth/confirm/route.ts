import { NextResponse, type NextRequest } from "next/server";
import { pathAfterLogin } from "@/lib/groups";
import { pocketbase } from "@/lib/pb/server";
import { NEXT_COOKIE, sessionCookie } from "@/lib/pb/session";

/** Target of the link in the login email: `?otp=<id>&code=<6 digits>`. Works in any browser. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const otpId = params.get("otp") ?? "";
  const code = params.get("code") ?? "";

  if (/^[a-z0-9]{15}$/.test(otpId) && /^\d{6}$/.test(code)) {
    const pb = pocketbase();
    try {
      await pb.collection("users").authWithOTP(otpId, code);
      // `next` is only known if the link opens in the browser that asked for it.
      const next = request.cookies.get(NEXT_COOKIE)?.value;
      const response = NextResponse.redirect(new URL(await pathAfterLogin(next, pb), request.url));
      response.cookies.set(sessionCookie(pb.authStore.token));
      response.cookies.delete(NEXT_COOKIE);
      return response;
    } catch {
      // Falls through to the error.
    }
  }
  return NextResponse.redirect(new URL("/login?error=enlace", request.url));
}
