// חיבור לשרת Cloudflare של SPOKEN (Worker + D1 + R2).
// כש-API_BASE_URL ב-data.js ריק, האפליקציה עובדת מקומית
// במכשיר כמו היום. כשממלאים את כתובת ה-Worker אחרי הפריסה,
// הכול מסונכרן: חשבונות, מופע, משתתפים, תמונות, סרטונים,
// אישורי הגעה ופוש לכל הנרשמים. ראו server/README.md.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { API_BASE_URL } from '../data';

const TOKEN_KEY = 'spoken-api-token';

export function apiEnabled() {
  return typeof API_BASE_URL === 'string' && API_BASE_URL.trim().length > 0;
}

function base() {
  return API_BASE_URL.trim().replace(/\/+$/, '');
}

export async function getToken() {
  try {
    return await AsyncStorage.getItem(TOKEN_KEY);
  } catch (e) {
    return null;
  }
}

export async function setToken(token) {
  try {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch (e) {}
}

export async function apiFetch(path, options = {}) {
  if (!apiEnabled()) throw new Error('השרת עדיין לא מחובר');
  const token = await getToken();
  const headers = { ...(options.headers || {}) };
  if (options.body && typeof options.body === 'string') {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${base()}${path}`, { ...options, headers });
  let data = null;
  try {
    data = await response.json();
  } catch (e) {}
  if (!response.ok) {
    throw new Error((data && data.error) || `שגיאת שרת (${response.status})`);
  }
  return data;
}

export async function apiRegister(username, password) {
  const data = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  await setToken(data.token);
  return data;
}

export async function apiLogin(username, password) {
  const data = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  await setToken(data.token);
  return data;
}

export function fetchState() {
  return apiFetch('/api/state');
}

export function putShow(show) {
  return apiFetch('/api/show', { method: 'PUT', body: JSON.stringify(show) });
}

export function putParticipants(participants) {
  return apiFetch('/api/participants', {
    method: 'PUT',
    body: JSON.stringify({ participants }),
  });
}

export function putManagers(managers) {
  return apiFetch('/api/managers', {
    method: 'PUT',
    body: JSON.stringify({ managers }),
  });
}

export function postRsvp(choice) {
  return apiFetch('/api/rsvp', { method: 'POST', body: JSON.stringify({ choice }) });
}

export function postAudition(entry) {
  return apiFetch('/api/auditions', { method: 'POST', body: JSON.stringify(entry) });
}

// העלאת תמונת פרופיל / סרטון של המשתתף המחובר ל-R2 בשרת.
export async function uploadMyMedia(kind, fileUri, title) {
  const form = new FormData();
  form.append('kind', kind);
  if (title) form.append('title', title);
  if (Platform.OS === 'web') {
    const blob = await (await fetch(fileUri)).blob();
    form.append('file', blob, kind === 'photo' ? 'profile.jpg' : 'video.mp4');
  } else {
    form.append('file', {
      uri: fileUri,
      name: kind === 'photo' ? 'profile.jpg' : 'video.mp4',
      type: kind === 'photo' ? 'image/jpeg' : 'video/mp4',
    });
  }
  return apiFetch('/api/participants/me/media', { method: 'POST', body: form });
}

export async function fetchVapidPublicKey() {
  const data = await apiFetch('/api/push/vapid-public-key');
  return data.publicKey;
}

export function savePushSubscription(subscription) {
  return apiFetch('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({ subscription }),
  });
}

export function fetchUsers() {
  return apiFetch('/api/users');
}
