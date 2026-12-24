const cacheName = "krikbuzz-offline-v1";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll([
          "/offline.html",
          "/offline.js",
          "/offline.css",
          "/icon-192.png",
          "/icon-512.png",
        ]),
      ),
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET")
    return;
  if (event.request.mode === "navigate" && url.pathname === "/") {
    event.respondWith(
      fetch(event.request).catch(() => caches.match("/offline.html")),
    );
  } else if (
    ["/offline.js", "/offline.css", "/icon-192.png", "/icon-512.png"].includes(
      url.pathname,
    )
  ) {
    event.respondWith(
      caches.match(event.request).then((r) => r || fetch(event.request)),
    );
  }
});
self.addEventListener("push", (event) => {
  if (!event.data) return;
  const { seq, body } = event.data.json();
  event.waitUntil(
    self.registration.showNotification("Krikbuzz Live", {
      body,
      tag: "wicket-" + seq,
      icon: "/icon-192.png",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/"));
});
