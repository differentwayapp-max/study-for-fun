// Study for fun – service worker: the app opens even without network.
// Bump VERSION on every deploy that changes the app shell.
const VERSION = 'sff-v198';
const SHELL = [
  '/',
  '/index.html',
  '/firebase-config.js',
  '/i18n.js',
  '/build-core.js',
  '/kid-rest.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase, Firestore, Functions and Google fonts always go to the network.
  if (url.origin !== location.origin) return;
  // Page navigations: always the network (no HTTP cache); the saved copy only when really offline.
  if (req.mode === 'navigate') {
    // only the app page itself is kept as the offline copy – never stand-alone pages (guide.html, terms.html, privacy.html)
    const app = url.pathname === '/' || url.pathname === '/index.html' || !url.pathname.endsWith('.html');
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => {
      if (r.ok && app) { const copy = r.clone(); caches.open(VERSION).then(c => c.put('/index.html', copy)); }
      return r;
    }).catch(() => fetch(req).catch(() => caches.match(app ? '/index.html' : req))));
    return;
  }
  // The app's own code files: network first too (cache only offline), so a new version is never held back.
  if (/\.(js|json|webmanifest)$/.test(url.pathname) && !url.pathname.endsWith('/sw.js')) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req)));
    return;
  }
  // Practice-set files and the catalog change on the server and are asked for with ?t=… – always the network, never cached.
  if (url.pathname.startsWith('/share/')) return;
  // Static files: cache first.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  })));
});

// Notifications (Web Push through Firebase Cloud Messaging – functions/push.js): the server sends a title, a body and the
// screen to open; this worker shows it (the page's Firebase code only asks for the token – no second service worker).
self.addEventListener('push', e => {
  let p = {}; try { p = e.data ? e.data.json() : {}; } catch (_) { return; }
  const n = p.notification || {}, d = p.data || {};
  if (!n.title) return;
  const link = (p.fcmOptions && p.fcmOptions.link) || d.link || '/';
  e.waitUntil(self.registration.showNotification(n.title, { body: n.body || '', icon: n.icon || '/icons/icon-192.png', badge: '/icons/icon-192.png',
    lang: n.lang || undefined, dir: n.dir || 'auto', tag: d.kind || 'sff', data: { link } }));
});
// a tap: the open app goes to that screen; none open → the app opens on it
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = (e.notification.data && e.notification.data.link) || '/';
  e.waitUntil((async () => {
    const url = new URL(link, self.location.origin), all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const mine = all.find(c => new URL(c.url).origin === self.location.origin);
    if (mine) { await mine.focus(); mine.postMessage({ sffGo: url.pathname + url.search }); return; }
    if (url.origin === self.location.origin) await self.clients.openWindow(url.href);
  })());
});
