/* Service worker: guarda todos os arquivos do app para uso 100% offline. */
const VERSION = 'i2df-viagens-v1.0.0';
const LOGO_URL = 'https://www.i2df.com.br/wp-content/uploads/2020/08/cropped-logo_preto_512x.png';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './modelo_i2df.xlsx', './css/app.css',
  './js/core.js', './js/db.js', './js/export.js', './js/app.js', './vendor/jszip.min.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.href === LOGO_URL) { // logomarca oficial: guarda uma cópia na primeira vez que carregar com internet
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(LOGO_URL);
      if (hit) return hit;
      try { const r = await fetch(LOGO_URL, { mode: 'no-cors' }); c.put(LOGO_URL, r.clone()); return r; } catch (_) { return Response.error(); }
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return r;
  }).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
