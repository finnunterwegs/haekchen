// Service Worker: hält die App-Dateien für den Offline-Betrieb vor.
// Online wird immer zuerst die neueste Version geladen, offline die zuletzt gespeicherte.
// Eine neue Version (neuer CACHE-Name) übernimmt app.js von selbst, sobald in der App gerade nichts offen ist.
const CACHE = 'haekchen-v30';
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

// Erinnerungen vom Erinnerungs-Dienst (Web-Push)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Häkchen', { body: d.body || '', tag: d.tag || undefined, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || './#today' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './#today', self.registration.scope).href;
  e.waitUntil((async () => {
    const cs = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { await c.focus(); return; }
    await clients.openWindow(url);
  })());
});
