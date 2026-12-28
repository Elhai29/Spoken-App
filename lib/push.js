// התראות דפדפן (Web Notifications) + רישום Service Worker.
// זה מאפשר התראה מקומית במכשיר שאישר התראות. פוש מרחוק לכל
// הנרשמים יתווסף עם השרת: ה-Service Worker ב-public/sw.js
// כבר יודע לקבל אירועי push ולהציג אותם עם שאלת ההגעה.
import { Platform } from 'react-native';
import { apiEnabled, fetchVapidPublicKey, savePushSubscription } from './api';

export function notificationsSupported() {
  return Platform.OS === 'web'
    && typeof window !== 'undefined'
    && 'Notification' in window;
}

export function notificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  return window.Notification.permission; // granted | denied | default
}

export async function registerServiceWorker() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined'
      || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch (e) {
    return null;
  }
}

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return 'unsupported';
  await registerServiceWorker();
  try {
    return await window.Notification.requestPermission();
  } catch (e) {
    return window.Notification.permission;
  }
}

// הצגת התראה במכשיר הזה, אם המשתמש אישר התראות.
export async function showLocalNotification(title, body) {
  if (notificationPermission() !== 'granted') return false;
  try {
    const registration = await registerServiceWorker();
    if (registration && registration.showNotification) {
      await registration.showNotification(title, {
        body,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        lang: 'he',
        dir: 'rtl',
        data: { url: '/' },
      });
      return true;
    }
    // eslint-disable-next-line no-new
    new window.Notification(title, { body, icon: '/icons/icon-192.png', lang: 'he', dir: 'rtl' });
    return true;
  } catch (e) {
    return false;
  }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

// רישום לפוש מהשרת: כשנקבע מועד חדש, ה-Worker שולח הודעה
// למכשיר הזה גם כשהאפליקציה סגורה.
export async function subscribeToPush() {
  if (!apiEnabled() || !notificationsSupported()) return false;
  const permission = await requestNotificationPermission();
  if (permission !== 'granted') return false;
  const registration = await registerServiceWorker();
  if (!registration || !registration.pushManager) return false;
  const publicKey = await fetchVapidPublicKey();
  if (!publicKey) return false;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });
  await savePushSubscription(subscription.toJSON());
  return true;
}
