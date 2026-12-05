const BASE = "http://wedo.invalid";

/**
 * Only same-site relative paths are allowed after login, so `?next=` can't
 * be used to send people to another site. Browsers drop tabs and newlines in
 * URLs ("/\t/evil.com" becomes "//evil.com"), so those are rejected too.
 */
export function safeNextPath(next: unknown, fallback = "/tareas"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || /[\t\r\n\\]/.test(next)) {
    return fallback;
  }
  return new URL(next, BASE).origin === BASE ? next : fallback;
}
