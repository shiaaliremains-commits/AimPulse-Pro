const CACHE_NAME = 'aimpulse-pro-v2.0.0';
const CORE = ['./', './index.html', './manifest.json', './css/app.css', './js/storage.js', './js/audio.js', './js/engine3d.js', './js/ui.js', './js/app.js'];
const OPT = ['./lib/three.module.min.js', './lib/three.core.min.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then(async (c) => {
    await c.addAll(CORE);
    await Promise.allSettled(OPT.map((u) => c.add(u)));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request).then((r) => {
    if (r && r.status === 200 && e.request.url.startsWith(self.location.origin)) {
      const cl = r.clone(); caches.open(CACHE_NAME).then((ca) => ca.put(e.request, cl));
    }
    return r;
  }).catch(() => c)));
});
