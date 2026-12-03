const CACHE_NAME = "al-maher-shell-v5";
const SHELL_URLS = [
  "/", "/download", "/manifest.json", "/logo.png", "/icon-192.png", "/icon-512.png", "/audio/adhan.mp3",
  "/audio/adhan_haram.mp3", "/audio/adhan_nabawi.mp3", "/audio/adhan_aqsa.mp3",
  "/audio/adhan_basit.mp3", "/audio/tone.mp3",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("al-maher-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  if (/^server\d+\.mp3quran\.net$/.test(url.hostname)) {
    event.respondWith(caches.open("al-maher-quran-v1").then(async (cache) => {
      const cached = await cache.match(request);
      return cached ?? fetch(request);
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request, { cache: "no-store" }).then(async (response) => {
      if (response.status === 404) {
        return (await caches.match("/")) ?? response;
      }
      if (response.ok) {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(async () => (await caches.match(request)) ?? (await caches.match("/"))));
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || SHELL_URLS.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached ?? fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    })));
  }
});
