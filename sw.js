// App files: network first, so updates arrive. Pose model files: saved after the first load.
const CACHE = 'form-coach-12';
const FILES = ['./', 'style.css', 'app.js', 'engine.js', 'demo.js', 'body.js', 'skeleton.js', 'coach.js', 'exercises.js', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith('http')) return;
  const own = new URL(request.url).origin === location.origin;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit && !own) return hit;
    try {
      const res = await fetch(request, own ? { cache: 'no-cache' } : {}); // always ask for the newest app files
      if (res.ok || res.type === 'opaque') e.waitUntil(cache.put(request, res.clone()));
      return res;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  })());
});
