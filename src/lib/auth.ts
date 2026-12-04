import { cache } from "react";
import { redirect } from "next/navigation";
import type { UserRecord } from "@/lib/pb/types";
import { createClient } from "@/lib/pb/server";
import { isLive, tokenPayload } from "@/lib/pb/session";

export type CurrentUser = { id: string; email: string };

/**
 * The signed-in person, checked with PocketBase (a forged or revoked token is
 * rejected there). Redirects to /login if there's no valid session.
 */
export const getUser = cache(async (): Promise<CurrentUser> => {
  const pb = await createClient();
  const payload = tokenPayload(pb.authStore.token);
  if (!isLive(payload)) redirect("/login");
  let user: UserRecord | null = null;
  try {
    user = await pb.collection("users").getOne<UserRecord>(payload.id, { fields: "id,email" });
  } catch {
    user = null;
  }
  if (!user) redirect("/login");
  return { id: user.id, email: user.email };
});
