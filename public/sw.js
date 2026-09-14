/* Online-first: never serve an old HTML bundle or silently replace fresh feeds. */
const CACHE = 'handelsekollen-offline-v1';
const base = new URL('./', self.location.href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new URL('offline.html', base).href)));
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate' || !event.request.url.startsWith(base.href)) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(new URL('offline.html', base).href)));
});
self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch { /* Show a useful fallback. */ }
  const place = typeof payload.place === 'string' ? payload.place.slice(0,100) : '';
  const target = new URL(base.href);
  if (place) target.searchParams.set('ort', place);
  event.waitUntil(self.registration.showNotification(place ? `Händelser i ${place}` : 'Händelsekollen', {
    body: typeof payload.body === 'string' ? payload.body.slice(0,240) : 'Det finns nya händelser att läsa.',
    icon: new URL('icons/icon-192.png', base).href,
    badge: new URL('icons/icon-192.png', base).href,
    tag: `ort-${place}`,
    data: { url: target.href }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || base.href, base);
  if (url.origin !== base.origin || url.pathname !== base.pathname) return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => client.url.startsWith(base.href));
    if (existing) { await existing.navigate(url.href); await existing.focus(); }
    else await self.clients.openWindow(url.href);
  })());
});
