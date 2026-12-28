// לוגיקת משתתפים: תמונת פרופיל, סרטונים אישיים ורשימת המופע הקרוב.
// כל משתתף שנוסף מקבל אוטומטית גישה לתמונת פרופיל ולהוספת
// סרטונים משלו (כשהוא מחובר עם שם המשתמש שלו), וסימון נפרד
// אם הוא מופיע במופע הקרוב — מסך הבית מציג רק את מסומני המופע
// הקרוב, לא העתק של כל רשימת המשתתפים.

export function normalizeParticipant(p, defaultsById = {}) {
  if (!p || typeof p !== 'object') return null;
  const name = String(p.name || '').trim();
  if (!name) return null;
  const fallback = defaultsById[p.id] || {};
  return {
    id: String(p.id || `p-${name}`),
    name,
    username: String(p.username || fallback.username || name).trim(),
    style: String(p.style || fallback.style || 'ספוקן וורד'),
    photoUri: p.photoUri || fallback.photoUri || null,
    inNextShow:
      typeof p.inNextShow === 'boolean' ? p.inNextShow : fallback.inNextShow === true,
    videos: Array.isArray(p.videos) ? p.videos : [],
  };
}

export function normalizeParticipants(list, defaults = []) {
  const defaultsById = {};
  defaults.forEach((p) => {
    if (p && p.id) defaultsById[p.id] = p;
  });
  const source = Array.isArray(list) && list.length > 0 ? list : defaults;
  return source.map((p) => normalizeParticipant(p, defaultsById)).filter(Boolean);
}

// רק מי שסומן למופע הקרוב — לא כל המשתתפים.
export function nextShowParticipants(participants) {
  return normalizeParticipants(participants).filter((p) => p.inNextShow);
}

export function isOwnParticipant(userName, participant) {
  const user = String(userName || '').trim();
  if (!user || !participant) return false;
  return user === String(participant.username || '').trim() || user === participant.name;
}

// משתתף יכול לעדכן רק את תמונת הפרופיל והסרטונים של עצמו.
// שדות אחרים (שם, סגנון, מופע קרוב) נשארים למנהלים.
export function applyOwnParticipantPatch(participants, userName, participantId, patch) {
  let changed = false;
  const next = normalizeParticipants(participants).map((p) => {
    if (p.id !== participantId) return p;
    if (!isOwnParticipant(userName, p)) return p;
    changed = true;
    return {
      ...p,
      photoUri:
        patch && Object.prototype.hasOwnProperty.call(patch, 'photoUri')
          ? patch.photoUri
          : p.photoUri,
      videos:
        patch && Array.isArray(patch.videos) ? patch.videos : p.videos,
    };
  });
  return { ok: changed, participants: next };
}

export function createParticipant({ name, username, style, inNextShow }) {
  const cleanName = String(name || '').trim();
  return {
    id: `p-${Date.now()}`,
    name: cleanName,
    username: String(username || '').trim() || cleanName,
    style: String(style || '').trim() || 'ספוקן וורד',
    photoUri: null,
    inNextShow: inNextShow === true,
    videos: [],
  };
}

// מועד מופע חדש: מסך הבית מתנקה. המשתתפים לא נמחקים — הם
// נשארים בלשונית המשתתפים עם התמונות והסרטונים שלהם, ורק
// סימון "המופע הקרוב" מתאפס עד שמסמנים את הליינאפ החדש.
// סרטונים מקומיים שנוספו ממסך הבית עוברים לגלריה של מחבר
// האפליקציה בלשונית המשתתפים, כדי שלא יאבדו.
export function resetForNewShow(participants, localVideos = [], ownerUsername = 'אלחי') {
  const archived = (Array.isArray(localVideos) ? localVideos : [])
    .filter((v) => v && v.url)
    .map((v) => ({ id: String(v.id), title: v.title || 'ביצוע', url: v.url }));
  return normalizeParticipants(participants).map((p) => {
    const isOwnerParticipant =
      p.username === ownerUsername || p.name === ownerUsername;
    const existingIds = new Set(p.videos.map((v) => String(v.id)));
    return {
      ...p,
      inNextShow: false,
      videos: isOwnerParticipant
        ? [...archived.filter((v) => !existingIds.has(v.id)), ...p.videos]
        : p.videos,
    };
  });
}
