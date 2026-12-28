// התראות מועד חדש ואישורי הגעה (RSVP).
// כשנקבע מועד מופע חדש נוצרת התראה לכל הנרשמים עם השאלה
// "האם אתה בעניין להגיע?" וכל אחד מסמן לאיזו מטרה הוא מגיע:
// קהל, מקריא שירה, או לא מגיע.
//
// חשוב: כרגע אין שרת, ולכן ההתראה והתשובות נשמרות במכשיר
// ומוצגות לכל נרשם שפותח את האפליקציה במכשיר הזה, ובנוסף
// נשלחת התראת דפדפן מקומית למי שאישר התראות. פוש אמיתי
// לכל המכשירים של כל הנרשמים דורש שרת עם Web Push / Expo
// Push (ראו PUBLISHING.md) — המבנה כאן מוכן לחיבור אליו.

export const RSVP_CHOICES = [
  { key: 'audience', label: 'מגיע כקהל 🎧' },
  { key: 'reader', label: 'מגיע להקריא שירה 🎤' },
  { key: 'not-coming', label: 'לא מגיע הפעם' },
];

export function createShowNotification(show, now = new Date()) {
  return {
    id: `show-${show.dateISO}`,
    type: 'new-show',
    title: 'נקבע מועד חדש ל-SPOKEN 🎤',
    question: 'האם אתה בעניין להגיע?',
    showTitle: show.title || 'מופע SPOKEN',
    dateISO: show.dateISO,
    location: show.location || '',
    createdAt: now.toISOString(),
  };
}

export function isValidRsvpChoice(choice) {
  return RSVP_CHOICES.some((c) => c.key === choice);
}

// תשובה אחת לכל נרשם לכל מופע; אפשר לשנות תשובה.
export function answerRsvp(rsvps, notificationId, userName, choice, now = new Date()) {
  const user = String(userName || '').trim();
  if (!user || !notificationId || !isValidRsvpChoice(choice)) {
    return { ok: false, rsvps: rsvps || {} };
  }
  const all = { ...(rsvps || {}) };
  all[notificationId] = {
    ...(all[notificationId] || {}),
    [user]: { choice, answeredAt: now.toISOString() },
  };
  return { ok: true, rsvps: all };
}

export function myRsvp(rsvps, notificationId, userName) {
  const user = String(userName || '').trim();
  if (!user || !rsvps || !rsvps[notificationId]) return null;
  const entry = rsvps[notificationId][user];
  return entry ? entry.choice : null;
}

export function summarizeRsvps(rsvps, notificationId) {
  const summary = { audience: [], reader: [], 'not-coming': [] };
  const answers = (rsvps && rsvps[notificationId]) || {};
  Object.entries(answers).forEach(([user, entry]) => {
    if (entry && summary[entry.choice]) summary[entry.choice].push(user);
  });
  return summary;
}
