/* Zaiq service worker — notifications only, no caching.
   Registered only when the user opts into water reminders.
   Reliable background push arrives with the APK; on the web,
   reminders fire while the app/PWA is alive, and the calendar
   route covers the phone reliably today. */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ('focus' in client) return client.focus();
        }
        return self.clients.openWindow('/dashboard');
      }),
  );
});
