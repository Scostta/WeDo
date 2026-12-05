import { NextResponse, type NextRequest } from "next/server";
import { pathAfterLogin } from "@/lib/groups";
import { pocketbase } from "@/lib/pb/server";
import { NEXT_COOKIE, sessionCookie } from "@/lib/pb/session";

/** «Entrar» on /auth/confirm: uses the one-time code from the email link. */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const otpId = String(form.get("otp") ?? "");
  const code = String(form.get("code") ?? "");

  if (/^[a-z0-9]{15}$/.test(otpId) && /^\d{6}$/.test(code)) {
    const pb = pocketbase();
    try {
      await pb.collection("users").authWithOTP(otpId, code);
      // `next` is only known if the link opens in the browser that asked for it.
      const next = request.cookies.get(NEXT_COOKIE)?.value;
      // 303: the browser follows it with a GET, not a second POST.
      const response = NextResponse.redirect(new URL(await pathAfterLogin(next, pb), request.url), 303);
      response.cookies.set(sessionCookie(pb.authStore.token));
      response.cookies.delete(NEXT_COOKIE);
      return response;
    } catch {
      // Falls through to the error.
    }
  }
  return NextResponse.redirect(new URL("/login?error=enlace", request.url), 303);
}
