// ============================================================
// הרשאות SPOKEN IL
// אלחי הוא מחבר האפליקציה ומנהל־העל (owner) — כל ההרשאות.
// מנהל (manager) יכול לערוך מופע, תוכן וסרטונים, אבל לא למנות
// או להסיר מנהלים ולא לשנות הרשאות־על.
// אורח/משתמש רגיל: צפייה בלבד.
//
// חשוב: כרגע הכניסה מקומית במכשיר בלבד (AsyncStorage), ולכן
// ההרשאות כאן הן שכבת ממשק ולוגיקה, לא אבטחה אמיתית מול
// מבקרים. לחשבונות אמיתיים צריך backend עם אימות בצד שרת,
// שבו התפקיד נשמר במסד הנתונים וכל פעולת עריכה נבדקת בשרת.
// ============================================================

export const OWNER_USERNAME = 'אלחי';
export const OWNER_NAME = 'אלחי כרמונה';

export const ROLES = {
  OWNER: 'owner',
  MANAGER: 'manager',
  USER: 'user',
  GUEST: 'guest',
};

export const ROLE_LABELS = {
  owner: 'מחבר האפליקציה · מנהל־על',
  manager: 'מנהל',
  user: 'משתמש',
  guest: 'אורח',
};

// פעולות והתפקידים שמורשים לבצע אותן.
const PERMISSIONS = {
  view: ['owner', 'manager', 'user', 'guest'],
  editShow: ['owner', 'manager'],
  editContent: ['owner', 'manager'],
  editParticipants: ['owner', 'manager'],
  editVideos: ['owner', 'manager'],
  deleteContent: ['owner'],
  manageManagers: ['owner'],
  managePermissions: ['owner'],
};

export function normalizeUsername(username) {
  return String(username || '').trim();
}

export function isOwner(username) {
  return normalizeUsername(username) === OWNER_USERNAME;
}

// הרשאות ברירת מחדל למנהל. אלחי יכול לשנות לכל אדם בנפרד.
export const MANAGER_DEFAULT_PERMISSIONS = {
  editShow: true,
  editContent: true,
  editParticipants: true,
  editVideos: true,
};

export const EDITABLE_PERMISSIONS = [
  { key: 'editShow', label: 'עריכת מופע (מיקום וזמן)' },
  { key: 'editContent', label: 'עריכת תוכן המופע (תיאור וקישור כרטיסים)' },
  { key: 'editParticipants', label: 'ניהול משתתפים' },
  { key: 'editVideos', label: 'עריכת סרטונים' },
];

// מנרמל רשימת מנהלים ישנה (מערך שמות) או מפת הרשאות חדשה
// { username: { editShow, editContent, editParticipants, editVideos } }
export function normalizePeople(managers) {
  const people = {};
  if (Array.isArray(managers)) {
    managers.forEach((name) => {
      const n = normalizeUsername(name);
      if (n && !isOwner(n)) people[n] = { ...MANAGER_DEFAULT_PERMISSIONS };
    });
    return people;
  }
  if (managers && typeof managers === 'object') {
    Object.entries(managers).forEach(([name, perms]) => {
      const n = normalizeUsername(name);
      if (!n || isOwner(n)) return;
      people[n] = { ...MANAGER_DEFAULT_PERMISSIONS, ...(perms || {}) };
      EDITABLE_PERMISSIONS.forEach(({ key }) => {
        people[n][key] = people[n][key] === true;
      });
    });
  }
  return people;
}

export function managerUsernames(managers) {
  return Object.keys(normalizePeople(managers));
}

export function permissionsForUser(username, managers) {
  const name = normalizeUsername(username);
  if (isOwner(name)) {
    return { editShow: true, editContent: true, editParticipants: true, editVideos: true };
  }
  const people = normalizePeople(managers);
  return people[name] || { editShow: false, editContent: false, editParticipants: false, editVideos: false };
}

export function roleForUser(username, managers = []) {
  const name = normalizeUsername(username);
  if (!name) return ROLES.GUEST;
  if (isOwner(name)) return ROLES.OWNER;
  if (managerUsernames(managers).includes(name)) return ROLES.MANAGER;
  return ROLES.USER;
}

export function can(role, action, customPermissions) {
  if (role === ROLES.OWNER) return true;
  // הרשאה אישית שהוגדרה על ידי אלחי גוברת למנהל.
  if (role === ROLES.MANAGER && customPermissions
      && Object.prototype.hasOwnProperty.call(customPermissions, action)) {
    return customPermissions[action] === true;
  }
  const allowed = PERMISSIONS[action];
  if (!allowed) return false;
  return allowed.includes(role);
}

export function canUser(username, managers, action) {
  return can(roleForUser(username, managers), action, permissionsForUser(username, managers));
}

// מינוי מנהל: רק מנהל־העל, שם תקין, לא הבעלים עצמו, לא כפול.
export function validateAddManager(actorUsername, managers, newUsername) {
  if (!isOwner(actorUsername)) {
    return { ok: false, error: 'רק מחבר האפליקציה (מנהל־העל) יכול למנות מנהלים.' };
  }
  const name = normalizeUsername(newUsername);
  if (name.length < 2) return { ok: false, error: 'יש להזין שם משתמש באורך 2 תווים לפחות.' };
  if (isOwner(name)) return { ok: false, error: 'אלחי הוא כבר מחבר האפליקציה ומנהל־העל, עם כל ההרשאות.' };
  const people = normalizePeople(managers);
  if (people[name]) return { ok: false, error: `${name} כבר מנהל.` };
  people[name] = { ...MANAGER_DEFAULT_PERMISSIONS };
  return { ok: true, username: name, managers: people, people };
}

export function validateRemoveManager(actorUsername, managers, username) {
  if (!isOwner(actorUsername)) {
    return { ok: false, error: 'רק מחבר האפליקציה (מנהל־העל) יכול להסיר מנהלים.' };
  }
  const name = normalizeUsername(username);
  if (isOwner(name)) return { ok: false, error: 'אי אפשר להסיר את מחבר האפליקציה מהרשאות־העל.' };
  const people = normalizePeople(managers);
  if (!people[name]) return { ok: false, error: `${name} אינו ברשימת המנהלים.` };
  delete people[name];
  return { ok: true, username: name, managers: people, people };
}


// אלחי מגדיר הרשאות לכל אדם. רק מנהל־העל יכול לשנות.
export function validateSetPersonPermissions(actorUsername, managers, username, permissions) {
  if (!isOwner(actorUsername)) {
    return { ok: false, error: 'רק מחבר האפליקציה (מנהל־העל) מגדיר הרשאות של אנשים.' };
  }
  const name = normalizeUsername(username);
  if (isOwner(name)) {
    return { ok: false, error: 'למחבר האפליקציה יש תמיד את כל ההרשאות; אי אפשר לצמצם אותן.' };
  }
  const people = normalizePeople(managers);
  if (!people[name]) return { ok: false, error: `${name} אינו מנהל. קודם מנה אותו כמנהל.` };
  const next = { ...people[name] };
  EDITABLE_PERMISSIONS.forEach(({ key }) => {
    if (permissions && Object.prototype.hasOwnProperty.call(permissions, key)) {
      next[key] = permissions[key] === true;
    }
  });
  people[name] = next;
  return { ok: true, username: name, managers: people, people, permissions: next };
}

// סיכום ההרשאות שמוצג מתחת לשם של האדם בכניסה לאתר.
export function permissionSummary(role, permissions, isParticipant) {
  const labels = [];
  if (role === 'owner') {
    EDITABLE_PERMISSIONS.forEach(({ label }) => labels.push(label));
    labels.push('מינוי מנהלים והגדרת הרשאות');
  } else if (role === 'manager') {
    EDITABLE_PERMISSIONS.forEach(({ key, label }) => {
      if (permissions && permissions[key] === true) labels.push(label);
    });
  }
  if (isParticipant) {
    labels.push('תמונת פרופיל משלך');
    labels.push('הוספת סרטונים משלך');
  }
  return labels;
}

// שורת התפקיד האדומה מתחת לשם במסך הבית.
export function roleHeadline(role, isParticipant) {
  if (role === 'owner') return 'מחבר האפליקציה · מנהל־על';
  if (role === 'manager' && isParticipant) return 'מנהל האתר · משתתף במופע 🎤';
  if (role === 'manager') return 'מנהל האתר · צוות SPOKEN 🎤';
  if (isParticipant) return 'משתתף במופע 🎤';
  if (role === 'user') return 'חבר קהילת SPOKEN 🎧';
  return null;
}
