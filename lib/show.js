// לוגיקת מופע וספירה לאחור — בלי תלות ב-React, כדי שאפשר לבדוק אותה בבדיקות.

export function parseShowDate(dateISO) {
  const d = new Date(dateISO);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isShowPast(dateISO, now = new Date()) {
  const target = parseShowDate(dateISO);
  if (!target) return true;
  return target.getTime() <= now.getTime();
}

// מחזיר טקסט ספירה לאחור, או null אם המופע כבר עבר / התאריך לא תקין.
export function countdownText(dateISO, now = new Date()) {
  const target = parseShowDate(dateISO);
  if (!target) return null;
  const distance = target.getTime() - now.getTime();
  if (distance <= 0) return null;

  const days = Math.floor(distance / 86400000);
  const hours = Math.floor((distance % 86400000) / 3600000);
  const minutes = Math.floor((distance % 3600000) / 60000);
  const seconds = Math.floor((distance % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, '0');

  if (days > 0) return `${days} ימים | ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function formatShowDate(dateISO) {
  const d = parseShowDate(dateISO);
  if (!d) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} בשעה ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// בודק קלט מטופס עריכת מופע: תאריך בפורמט DD/MM/YYYY ושעה HH:MM.
// extra אופציונלי: { title, note, ticketsUrl }.
export function validateShowInput(dateStr, timeStr, location, extra = {}) {
  const dateMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(dateStr || '').trim());
  if (!dateMatch) return { ok: false, error: 'תאריך לא תקין. יש להזין בפורמט DD/MM/YYYY, למשל 18/06/2026' };

  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || '').trim());
  if (!timeMatch) return { ok: false, error: 'שעה לא תקינה. יש להזין בפורמט HH:MM, למשל 20:30' };

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return { ok: false, error: 'התאריך או השעה מחוץ לטווח התקין' };
  }
  if (!String(location || '').trim()) {
    return { ok: false, error: 'יש להזין מיקום למופע' };
  }

  const d = new Date(year, month - 1, day, hour, minute, 0);
  if (d.getDate() !== day || d.getMonth() !== month - 1 || d.getFullYear() !== year) {
    return { ok: false, error: 'התאריך לא קיים בלוח השנה' };
  }
  if (d.getTime() <= Date.now()) {
    return { ok: false, error: 'המופע חייב להיות בעתיד' };
  }

  const ticketsUrl = String(extra.ticketsUrl || '').trim();
  if (ticketsUrl && !/^https?:\/\/\S+$/.test(ticketsUrl)) {
    return { ok: false, error: 'קישור הכרטיסים חייב להתחיל ב־https:// או להיות ריק' };
  }

  const pad = (n) => String(n).padStart(2, '0');
  return {
    ok: true,
    dateISO: `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00`,
    location: String(location).trim(),
    title: String(extra.title || '').trim() || 'מופע SPOKEN',
    note: String(extra.note || '').trim(),
    ticketsUrl,
  };
}

export function showDateToInputs(dateISO) {
  const d = parseShowDate(dateISO);
  if (!d) return { dateStr: '', timeStr: '' };
  const pad = (n) => String(n).padStart(2, '0');
  return {
    dateStr: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`,
    timeStr: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}
