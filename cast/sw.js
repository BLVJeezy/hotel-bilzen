/* Villa Amano TV · netwerk eerst, cache als terugval (zodat de app op iPad/iPhone ook offline opent). */
const C = 'va-cast-v1';
const SHELL = ['/cast/', '/cast/app.js', '/cast/app.css', '/cast/i18n.js', '/lib/qrcode.js', '/img/logo_full.png', '/img/logo_a.png', '/beheer-fonts/jost.woff2', '/beheer-fonts/cormorant-garamond.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/vid/')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
