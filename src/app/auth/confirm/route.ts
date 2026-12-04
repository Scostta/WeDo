import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { pathAfterLogin } from "@/lib/groups";
import { createClient } from "@/lib/supabase/server";

/** Target of the link in the login email. Works in any browser (no PKCE verifier needed). */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      return NextResponse.redirect(new URL(await pathAfterLogin(params.get("next")), request.url));
    }
  }
  return NextResponse.redirect(new URL("/login?error=enlace", request.url));
}
