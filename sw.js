/* NEXORA offline shell and runtime cache.
 * Keep this file ES5-compatible for older Android browsers/WebViews.
 */
var CACHE_NAME = "nexora-v254";
var APP_FILES = ["./","./index.html","./product-studio.html","./track.html","./manifest.json","./icon.svg","./icon-192.png"];

self.addEventListener("install", function(event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function(cache) {
    return cache.addAll(APP_FILES);
  }).then(function() { return self.skipWaiting(); }));
});

self.addEventListener("activate", function(event) {
  event.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(key) {
      return key.indexOf("nexora-") === 0 && key !== CACHE_NAME;
    }).map(function(key) { return caches.delete(key); }));
  }).then(function() { return self.clients.claim(); }));
});

self.addEventListener("push", function(event) {
  var payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch (error) {
    try { payload = { notification: { body: event.data ? event.data.text() : "" } }; }
    catch (ignored) {}
  }
  var notification = payload.notification || payload.data || {};
  var data = payload.data || {};
  var webpush = payload.webpush || {};
  var webpushOptions = webpush.fcmOptions || {};
  var fcmOptions = payload.fcmOptions || {};
  var options = {
    body: notification.body || "لديك إشعار جديد في NEXORA.",
    icon: "./icon.svg",
    badge: "./icon.svg",
    data: { url: notification.click_action || fcmOptions.link || webpushOptions.link || data.url || "./?open=notifications" },
    tag: data.tag || "nexora-notification",
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(notification.title || "NEXORA", options));
});

self.addEventListener("notificationclick", function(event) {
  event.notification.close();
  var notificationData = event.notification.data || {};
  var target = new URL(notificationData.url || "./?open=notifications", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function(clientsList) {
    var chain = Promise.resolve();
    var focused = false;
    clientsList.forEach(function(client) {
      if (!focused && client.url.indexOf(self.location.origin) === 0 && client.focus) {
        focused = true;
        chain = Promise.resolve(client.focus()).then(function() {
          if (client.navigate) return client.navigate(target);
        });
      }
    });
    return chain.then(function() {
      if (!focused && self.clients.openWindow) return self.clients.openWindow(target);
    });
  }));
});

self.addEventListener("fetch", function(event) {
  var request = event.request;
  if (request.method !== "GET") return;
  var url;
  try { url = new URL(request.url); } catch (error) { return; }
  if (url.origin !== self.location.origin) return;

  var isNavigation = request.mode === "navigate";
  var cacheKey = isNavigation ? "./index.html" : request;
  var update = fetch(request).then(function(response) {
    if (response && response.ok && response.type !== "opaque") {
      return caches.open(CACHE_NAME).then(function(cache) {
        return cache.put(cacheKey, response.clone()).then(function() { return response; });
      });
    }
    return response;
  });

  event.respondWith(caches.match(cacheKey).then(function(cached) {
    if (cached) {
      event.waitUntil(update.then(function() {}, function() {}));
      return cached;
    }
    return update.catch(function() {
      if (isNavigation) return caches.match("./index.html");
      return undefined;
    });
  }));
});
