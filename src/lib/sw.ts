/**
 * The one service worker URL. Offline caching only in production (`?cache=1`):
 * in `pnpm dev` it would serve stale pages over hot reload. Push works in both.
 */
export const SW_URL = process.env.NODE_ENV === "production" ? "/sw.js?cache=1" : "/sw.js";

export function registerServiceWorker() {
  return navigator.serviceWorker.register(SW_URL);
}

/** Forget the cached pages (they contain the group's data): on sign out. */
export async function clearCachedPages() {
  if (!("caches" in window)) return;
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith("wedo-pages")).map((k) => caches.delete(k)));
}
