// SPOKEN Service Worker: התראות מועד חדש.
// כשיוקם שרת Web Push, הוא ישלח לכאן אירועי push עם פרטי
// המופע, וההתראה תוצג גם כשהאפליקציה סגורה. לחיצה פותחת
// את האפליקציה כדי לסמן קהל / מקריא שירה / לא מגיע.

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'נקבע מועד חדש ל-SPOKEN 🎤';
  const body = data.body || 'האם אתה בעניין להגיע? פתח את האפליקציה וסמן: קהל או מקריא שירה.';
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      lang: 'he',
      dir: 'rtl',
      data: { url: data.url || '/?rsvp=1' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/?rsvp=1';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({ type: 'spoken-open-rsvp' });
          return client;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return null;
    })
  );
});
