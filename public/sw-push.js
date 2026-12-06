/* Service Worker Push Notifications Handler for ViroKlipz */
self.addEventListener('push', function (event) {
  if (!event.data) return;
  let payload = { title: 'ViroKlipz', body: 'Tienes una nueva notificación.', url: '/' };
  try {
    const parsed = event.data.json();
    if (parsed && typeof parsed === 'object') {
      payload = {
        title: parsed.title || 'ViroKlipz',
        body: parsed.body || 'Tienes una nueva notificación.',
        url: parsed.url || '/',
        tag: parsed.tag || 'viroklipz-notif',
      };
    }
  } catch {
    payload.body = event.data.text() || payload.body;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag || 'viroklipz-notif',
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
