import { NextResponse, type NextRequest } from "next/server";
import { ACTIVE_GROUP_COOKIE } from "@/lib/groups";
import { SESSION_COOKIE } from "@/lib/pb/session";

/**
 * PocketBase rejected the session (account gone, token revoked): forget it and
 * go to /bienvenida. The proxy can't tell on its own, it only reads the token.
 */
export function GET(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/bienvenida", request.url));
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(ACTIVE_GROUP_COOKIE);
  return response;
}
