// Staff PWA worker. Scope is limited to the private portal path; never caches API or WebSocket traffic.
const CACHE = 'paws-staff-v2';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('push', e => {
  let d = { title: 'Personal Paws', body: 'There is an update to an application.', url: '__PORTAL__' };
  try { d = { ...d, ...e.data.json() }; } catch {}
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: '/assets/favicon.png', badge: '/assets/favicon.png', data: { url: d.url }, tag: d.tag || 'paws-update' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { c.navigate(e.notification.data.url || '__PORTAL__'); return c.focus(); }
    return clients.openWindow(e.notification.data.url || '__PORTAL__');
  }));
});
