/**
 * Only same-site relative paths are allowed after login, so `?next=` can't
 * be used to send people to another site.
 */
export function safeNextPath(next: unknown, fallback = "/tareas"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
