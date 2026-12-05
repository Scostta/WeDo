// WeDo service worker.
//  * Web Push: show the notification, open the task when tapped.
//  * Offline, read-only (only when registered with ?cache=1, i.e. production):
//    app pages are network-first and fall back to the last copy seen (or
//    /offline); hashed static files, fonts and icons are cache-first.
//    Server Actions (POST) are never cached: editing needs a connection.

const VERSION = "v1";
const STATIC = `wedo-static-${VERSION}`;
const PAGES = `wedo-pages-${VERSION}`;
const CACHING = new URL(self.location.href).searchParams.has("cache");
const PRECACHE = ["/offline", "/manifest.webmanifest", "/icon-192.png", "/favicon.svg", "/brand/wedo-logo-compacto.svg"];
const APP_PAGES = ["/tareas", "/timeline", "/resumen", "/grupo", "/ajustes"];

self.addEventListener("install", (event) => {
  if (CACHING) event.waitUntil(caches.open(STATIC).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("wedo-") && k !== STATIC && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isAppPage = (path) => APP_PAGES.some((p) => path === p || path.startsWith(`${p}/`));

async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: STATIC });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC)).put(request, response.clone());
  return response;
}

async function networkFirstPage(request, url) {
  try {
    const response = await fetch(request);
    // Keep the last good copy of each app page (one per path: ?tarea=… shares it).
    if (response.ok && !response.redirected && isAppPage(url.pathname)) {
      (await caches.open(PAGES)).put(url.pathname, response.clone());
    }
    return response;
  } catch {
    return (
      (await caches.match(url.pathname, { cacheName: PAGES })) ??
      (await caches.match("/offline", { cacheName: STATIC })) ??
      Response.error()
    );
  }
}

self.addEventListener("fetch", (event) => {
  if (!CACHING) return;
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request, url));
  }
});

// Signing out: forget the pages (they contain the group's data).
self.addEventListener("message", (event) => {
  if (event.data === "clear-pages") event.waitUntil(caches.delete(PAGES));
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "WeDo", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "WeDo", {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/favicon-32.png",
      tag: data.tag,
      lang: "es",
      data: { url: data.url || "/tareas" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/tareas", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (w.url.startsWith(self.location.origin) && "focus" in w) {
          // navigate() fails on a window this worker doesn't control (and on some iOS versions).
          return w
            .navigate(url)
            .then((page) => (page ?? w).focus())
            .catch(() => self.clients.openWindow(url));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
