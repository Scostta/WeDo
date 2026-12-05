import { cache } from "react";
import { redirect } from "next/navigation";
import type { UserRecord } from "@/lib/pb/types";
import { createClient, isNotFound } from "@/lib/pb/server";
import { isLive, tokenPayload } from "@/lib/pb/session";

export type CurrentUser = { id: string; email: string };

/**
 * The signed-in person, checked with PocketBase (a forged or revoked token is
 * rejected there). Redirects to /login if there's no valid session. A session
 * PocketBase rejects goes through /auth/salir, which deletes the cookie: the
 * proxy only reads the token, and would send a live-looking one back here.
 * If PocketBase can't answer, it throws (error screen with «Reintentar»).
 */
export const getUser = cache(async (): Promise<CurrentUser> => {
  const pb = await createClient();
  const payload = tokenPayload(pb.authStore.token);
  if (!isLive(payload)) redirect("/login");
  let user: UserRecord;
  try {
    user = await pb.collection("users").getOne<UserRecord>(payload.id, { fields: "id,email" });
  } catch (error) {
    if (isNotFound(error) || (error as { status?: number }).status === 401) redirect("/auth/salir");
    throw error;
  }
  return { id: user.id, email: user.email };
});
