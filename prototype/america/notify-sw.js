const service = new URL(self.location.href).searchParams.get('service') || '';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let lock = {};
  try {
    lock = event.data ? event.data.json() : {};
  } catch {}
  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const page of pages) page.postMessage({ type: 'login-notify', id: lock.id });
      await self.registration.showNotification(String(lock.from || 'Login.gov'), {
        body: String(lock.text || 'You have a new message'),
        tag: String(lock.id || 'login-notify'),
        icon: 'apple-touch-icon.png',
        data: { id: lock.id },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = pages.find((page) => page.url.startsWith(self.registration.scope));
      if (open) {
        open.postMessage({ type: 'login-notify', id: event.notification.data && event.notification.data.id });
        return open.focus();
      }
      return self.clients.openWindow(`${self.registration.scope}?start=notices&notify=${encodeURIComponent(service)}`);
    })(),
  );
});
