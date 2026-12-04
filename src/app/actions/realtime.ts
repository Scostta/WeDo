"use server";

import { cookies } from "next/headers";
import { isLive, SESSION_COOKIE, tokenPayload } from "@/lib/pb/session";

/**
 * The session token for the browser's Realtime connection. The cookie is
 * httpOnly; the token travels only here, to the person it belongs to, and
 * PocketBase applies the same API rules to what it sends back.
 */
export async function realtimeToken(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token && isLive(tokenPayload(token)) ? token : null;
}
