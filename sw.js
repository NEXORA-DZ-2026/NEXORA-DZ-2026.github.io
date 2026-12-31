const CACHE_NAME = "nexora-v245";


const APP_FILES = [
  "./",
  "./index.html",
  "./product-studio.html",
  "./track.html",
  "./manifest.json",
  "./nexora-config.js",
  "./icon.svg",
  "./icon-192.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("nexora-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) {
    try { payload = { notification: { body: event.data ? event.data.text() : "" } }; } catch (_) {}
  }
  const notification = payload.notification || payload.data || {};
  const title = notification.title || "NEXORA";
  const options = {
    body: notification.body || "لديك إشعار جديد في NEXORA.",
    icon: "./icon.svg",
    badge: "./icon.svg",
    data: { url: notification.click_action || payload.fcmOptions?.link || payload.webpush?.fcmOptions?.link || payload.data?.url || "./?open=notifications" },
    tag: payload.data?.tag || "nexora-notification",
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./?open=notifications", self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clientsList) {
      if (client.url.startsWith(self.location.origin) && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(request).then((cached) => cached || caches.match("./index.html")))
    );
    return;
  }

  // Never cache API, auth, database, storage, or function traffic.
  if (url.pathname.startsWith("/rest/") ||
      url.pathname.startsWith("/auth/") ||
      url.pathname.startsWith("/storage/") ||
      url.pathname.startsWith("/functions/") ||
      url.pathname.includes("/realtime/")) return;

  // Cache only same-origin static assets. Runtime API/user data stays network-only.
  const isStaticAsset = /\\.(?:js|mjs|css|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf)$/i.test(url.pathname);
  if (!isStaticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) {
      // Refresh in the background while keeping repeat navigation fast.
      event.waitUntil((async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok && fresh.type === "basic") await cache.put(request, fresh.clone());
        } catch (_) { /* Keep the last known good static asset. */ }
      })());
      return cached;
    }
    try {
      const fresh = await fetch(request);
      if (fresh.ok && fresh.type === "basic") await cache.put(request, fresh.clone());
      return fresh;
    } catch (error) {
      throw error;
    }
  })());
});