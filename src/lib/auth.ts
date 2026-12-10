import { cache } from "react";
import { redirect } from "next/navigation";
import type { UserRecord } from "@/lib/pb/types";
import { photoUrl } from "@/lib/pb/files";
import { createClient, isNotFound } from "@/lib/pb/server";
import { isLive, tokenPayload } from "@/lib/pb/session";

/** `photo`: the URL of my profile photo, or null (my initial). */
export type CurrentUser = { id: string; email: string; photo: string | null };

/**
 * The signed-in person, checked with PocketBase (a forged or revoked token is
 * rejected there). Redirects to /bienvenida if there's no valid session. A session
 * PocketBase rejects goes through /auth/salir, which deletes the cookie: the
 * proxy only reads the token, and would send a live-looking one back here.
 * If PocketBase can't answer, it throws (error screen with «Reintentar»).
 */
export const getUser = cache(async (): Promise<CurrentUser> => {
  const pb = await createClient();
  const payload = tokenPayload(pb.authStore.token);
  if (!isLive(payload)) redirect("/bienvenida");
  let user: UserRecord;
  try {
    user = await pb.collection("users").getOne<UserRecord>(payload.id, { fields: "id,email,avatar" });
  } catch (error) {
    if (isNotFound(error) || (error as { status?: number }).status === 401) redirect("/auth/salir");
    throw error;
  }
  return { id: user.id, email: user.email, photo: photoUrl(user.id, user.avatar) };
});

/**
 * Like getUser(), for public pages (join link, new group): null instead of
 * redirecting when nobody is signed in or PocketBase rejects the session.
 */
export const optionalUser = cache(async (): Promise<CurrentUser | null> => {
  const pb = await createClient();
  const payload = tokenPayload(pb.authStore.token);
  if (!isLive(payload)) return null;
  try {
    const user = await pb.collection("users").getOne<UserRecord>(payload.id, { fields: "id,email,avatar" });
    return { id: user.id, email: user.email, photo: photoUrl(user.id, user.avatar) };
  } catch (error) {
    if (isNotFound(error) || (error as { status?: number }).status === 401) return null;
    throw error;
  }
});
