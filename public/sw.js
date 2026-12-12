// Minimal pass-through service worker — satisfies PWA installability checks without
// caching anything yet. Every request just goes straight to the network.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Intentionally no-op: let the browser handle the request normally.
});
