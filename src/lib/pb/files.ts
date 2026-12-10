import { pbUrl } from "./env";

/** Expand a membership's user with only what the screens need: their photo. */
export const WITH_PHOTO = { expand: "user", fields: "*,expand.user.id,expand.user.avatar" } as const;

/** The browser's address of someone's profile photo (users.avatar), or null without one. */
export function photoUrl(userId: string, file: string | undefined | null): string | null {
  return file ? `${pbUrl()}/api/files/users/${userId}/${encodeURIComponent(file)}` : null;
}
