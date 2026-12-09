/** A path inside a group: groupPath("abc…", "/tareas?tarea=x") → "/abc…/tareas?tarea=x". */
export function groupPath(groupId: string, path: string): string {
  return `/${groupId}${path}`;
}

/** The group of a path like /<15-char id>/tareas, or null. */
export function groupInPath(pathname: string): string | null {
  return pathname.match(/^\/([a-z0-9]{15})(?:\/|$)/)?.[1] ?? null;
}

/** The last group opened (set by the proxy): where the app opens from its icon. */
export const ACTIVE_GROUP_COOKIE = "wedo_group";

/** Cookie of the last group opened (one year). */
export function activeGroupCookie(groupId: string) {
  return {
    name: ACTIVE_GROUP_COOKIE,
    value: groupId,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
}
