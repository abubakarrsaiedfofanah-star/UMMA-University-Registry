const SHELL_CACHE = "umma-registry-shell-v2";
const BASE_PATH = new URL(self.registration.scope).pathname;
const SHELL_FILES = ["", "manifest.webmanifest", "pwa-icon.svg", "pwa-icon-192.png", "pwa-icon-512.png", "umma-mark.svg"].map((path) => new URL(path, self.registration.scope).toString());

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("umma-registry-") && key !== SHELL_CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match(new URL(BASE_PATH, self.location.origin).toString())) || Response.error()));
    return;
  }

  const isPublicAsset = url.pathname.startsWith(`${BASE_PATH}assets/`) || url.pathname.startsWith(`${BASE_PATH}media/`) || (url.pathname.startsWith(BASE_PATH) && /\.(svg|webmanifest)$/.test(url.pathname));
  if (!isPublicAsset) return;

  event.respondWith(caches.match(request).then((cached) => {
    if (cached) return cached;
    return fetch(request).then((response) => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        void caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    });
  }));
});
