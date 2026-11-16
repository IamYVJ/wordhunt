// Service worker: precache the app shell (cache-first) and the dictionary (separate, long-lived cache).
const CACHE = 'wordhunt-v2', DICT = 'wordhunt-dict-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/styles.css', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['main', 'config', 'storage', 'session', 'trace', 'board', 'solver', 'scoring', 'modes', 'rng', 'dict', 'site-footer'].map((n) => `js/${n}.js`)];
const EXTERNAL = ['https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'];
const HOSTS = new Set(['unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com']);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
    await Promise.allSettled(EXTERNAL.map((u) => c.add(u)));
    const d = await caches.open(DICT);
    if (!(await d.match('data/words.txt'))) await d.add(new Request('data/words.txt', { cache: 'reload' })).catch(() => {});
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k !== DICT && k.startsWith('wordhunt-') && !k.startsWith('wordhunt-dict')) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin !== location.origin && !HOSTS.has(url.hostname)) return;
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && (url.origin === location.origin || HOSTS.has(url.hostname))) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    } catch { return (await caches.match('index.html')) || Response.error(); }
  })());
});
