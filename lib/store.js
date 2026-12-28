// אחסון מקומי במכשיר (AsyncStorage) לנתוני ניהול:
// רשימת מנהלים, עדכון מופע, משתתפים שנוספו וסרטונים מקומיים.
// זה נשמר במכשיר הזה בלבד. כדי שהעדכונים יופיעו אצל כל
// המבקרים צריך backend משותף (שרת + מסד נתונים) — ראו README.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MANAGER_USERNAMES, NEXT_SHOW, PARTICIPANTS } from '../data';
import { normalizePeople } from './permissions';
import { normalizeParticipants } from './participants';

export const KEYS = {
  managers: 'spoken-managers',
  show: 'spoken-next-show-override',
  participants: 'spoken-participants',
  localVideos: 'spoken-local-videos',
  showNotification: 'spoken-show-notification',
  rsvps: 'spoken-rsvps',
};

async function loadJSON(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed == null ? fallback : parsed;
  } catch (e) {
    return fallback;
  }
}

async function saveJSON(key, value) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

// מחזיר מפת הרשאות לכל אדם: { username: { editShow, ... } }
export async function loadManagers() {
  const saved = await loadJSON(KEYS.managers, null);
  if (saved != null) return normalizePeople(saved);
  return normalizePeople(MANAGER_USERNAMES);
}

export function saveManagers(managers) {
  return saveJSON(KEYS.managers, normalizePeople(managers));
}

export async function loadShow() {
  const saved = await loadJSON(KEYS.show, null);
  if (saved && typeof saved === 'object' && saved.dateISO) {
    return { ...NEXT_SHOW, ...saved };
  }
  return NEXT_SHOW;
}

export function saveShow(show) {
  return saveJSON(KEYS.show, show);
}

export async function loadParticipants() {
  const saved = await loadJSON(KEYS.participants, null);
  // נרמול מוסיף למשתתפים ותיקים תמונת פרופיל, שם משתמש וסימון
  // מופע קרוב, בלי לאבד את מה שכבר נשמר במכשיר.
  return normalizeParticipants(saved, PARTICIPANTS);
}

export function saveParticipants(participants) {
  return saveJSON(KEYS.participants, normalizeParticipants(participants, PARTICIPANTS));
}

export async function loadLocalVideos() {
  const saved = await loadJSON(KEYS.localVideos, []);
  return Array.isArray(saved) ? saved : [];
}

export function saveLocalVideos(videos) {
  return saveJSON(KEYS.localVideos, videos);
}

export async function loadShowNotification() {
  const saved = await loadJSON(KEYS.showNotification, null);
  return saved && saved.id ? saved : null;
}

export function saveShowNotification(notification) {
  return saveJSON(KEYS.showNotification, notification);
}

export async function loadRsvps() {
  const saved = await loadJSON(KEYS.rsvps, {});
  return saved && typeof saved === 'object' ? saved : {};
}

export function saveRsvps(rsvps) {
  return saveJSON(KEYS.rsvps, rsvps || {});
}
