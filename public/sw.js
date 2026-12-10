// WeDo service worker.
//  * Web Push: show the notification, open the task when tapped.
//  * Offline, read-only (only when registered with ?cache=1, i.e. production):
//    app pages are network-first and fall back to the last copy seen (or
//    /offline.html, plain HTML: it works without the app's JS); hashed static files, fonts and icons are cache-first.
//    Server Actions (POST) are never cached: editing needs a connection.

const VERSION = "v3";
const STATIC = `wedo-static-${VERSION}`;
const PAGES = `wedo-pages-${VERSION}`;
const CACHING = new URL(self.location.href).searchParams.has("cache");
const PRECACHE = ["/offline.html", "/manifest.webmanifest", "/icon-192.png", "/favicon.svg", "/brand/wedo-logo-compacto.svg"];
// A group's tabs (/<group id>/tareas…), the list of groups and the settings.
const GROUP_PAGE = /^\/[a-z0-9]{15}\/(tareas|timeline|resumen|grupo)$/;
const LAST_GROUP = "/__last-group";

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

const isAppPage = (path) => GROUP_PAGE.test(path) || path === "/grupos" || path === "/ajustes" || path === "/cuenta" || path === "/ayuda";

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
      const cache = await caches.open(PAGES);
      await cache.put(url.pathname, response.clone());
      // The app's start (/) redirects to the last group: remember it for offline.
      if (GROUP_PAGE.test(url.pathname)) await cache.put(LAST_GROUP, new Response(url.pathname.replace(/\/[a-z]+$/, "/tareas")));
    }
    return response;
  } catch {
    if (url.pathname === "/") {
      const last = await caches.match(LAST_GROUP, { cacheName: PAGES });
      if (last) return Response.redirect(new URL(await last.text(), url.origin).href, 302);
    }
    const saved = await caches.match(url.pathname, { cacheName: PAGES });
    if (saved) return saved;
    // Not saved here: the offline page, at its own address (served under another
    // one, the app there would try to load the real page and show an error).
    if (url.pathname !== "/offline.html") {
      const back = encodeURIComponent(url.pathname + url.search);
      return Response.redirect(new URL(`/offline.html?desde=${back}`, url.origin).href, 302);
    }
    return (await caches.match("/offline.html", { cacheName: STATIC })) ?? Response.error();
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
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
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
