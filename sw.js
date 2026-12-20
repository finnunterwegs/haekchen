// Service Worker: hält die App-Dateien für den Offline-Betrieb vor.
// Online wird immer zuerst die neueste Version geladen, offline die zuletzt gespeicherte.
const CACHE = 'haekchen-v3';
const FILES = ['./', './index.html', './style.css', './app.js', './config.js', './vendor/firebase.js', './manifest.webmanifest', './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = req.mode === 'navigate' ? './' : req;
    const net = fetch(req).then(res => { if (res.ok) cache.put(key, res.clone()); return res; });
    net.catch(() => {});
    const timeout = new Promise(r => setTimeout(r, 3000));
    try {
      const res = await Promise.race([net, timeout]);
      if (res) return res;
    } catch {}
    const hit = await cache.match(key, { ignoreSearch: true });
    return hit || net;
  })());
});
