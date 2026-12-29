// שרת SPOKEN על Cloudflare Worker: חשבונות, מופע, משתתפים,
// מדיה ב-R2, התראות מועד חדש עם RSVP ו-Web Push.
// בלי תלויות חיצוניות. סודות: JWT_SECRET, VAPID_PRIVATE_KEY.

import { hashPassword, verifyPassword, signJwt, verifyJwt } from './auth.js';
import { sendWebPush } from './webpush.js';

const PERMISSION_KEYS = ['editShow', 'editContent', 'editParticipants', 'editVideos'];
const RSVP_CHOICES = ['audience', 'reader', 'not-coming'];

// ---------- עזרים ----------

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = [env.ALLOWED_ORIGIN].filter(Boolean);
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const allowOrigin = allowed.includes(origin) || isLocalhost ? origin : (env.ALLOWED_ORIGIN || '*');
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(request, env, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(request, env) },
  });
}

function errorJson(request, env, status, message) {
  return json(request, env, { error: message }, status);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch (e) {
    return null;
  }
}

function parsePermissions(text) {
  try {
    const parsed = JSON.parse(text || '{}');
    const out = {};
    PERMISSION_KEYS.forEach((key) => { out[key] = parsed[key] === true; });
    return out;
  } catch (e) {
    const out = {};
    PERMISSION_KEYS.forEach((key) => { out[key] = false; });
    return out;
  }
}

function effectiveUser(row, env) {
  if (!row) return null;
  const isOwner = row.username === env.OWNER_USERNAME || row.role === 'owner';
  const permissions = isOwner
    ? Object.fromEntries(PERMISSION_KEYS.map((key) => [key, true]))
    : parsePermissions(row.permissions);
  return {
    id: row.id,
    username: row.username,
    role: isOwner ? 'owner' : row.role,
    permissions,
  };
}

function can(user, permission) {
  return !!user && (user.role === 'owner' || user.permissions[permission] === true);
}

async function authenticate(request, env) {
  const header = request.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token || !env.JWT_SECRET) return null;
  const payload = await verifyJwt(token, env.JWT_SECRET);
  if (!payload || !payload.sub) return null;
  const row = await env.DB.prepare(
    'SELECT id, username, role, permissions FROM users WHERE username = ?'
  ).bind(payload.sub).first();
  return effectiveUser(row, env);
}

async function issueToken(user, env) {
  return signJwt({ sub: user.username, role: user.role }, env.JWT_SECRET);
}

function mediaUrl(request, key) {
  if (!key) return null;
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  return `${new URL(request.url).origin}/media/${encoded}`;
}

function mapParticipant(request, row) {
  let videos = [];
  try {
    videos = JSON.parse(row.videos || '[]');
  } catch (e) {
    videos = [];
  }
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    style: row.style,
    photoUri: mediaUrl(request, row.photo_key),
    inNextShow: row.in_next_show === 1,
    videos: (Array.isArray(videos) ? videos : []).map((v) => ({
      id: String(v.id),
      title: v.title || 'ביצוע',
      url: v.key ? mediaUrl(request, v.key) : (v.url || null),
    })),
  };
}

async function latestNotification(env) {
  return env.DB.prepare(
    'SELECT * FROM notifications ORDER BY created_at DESC, rowid DESC LIMIT 1'
  ).first();
}

async function rsvpSummary(env, notificationId) {
  const summary = { audience: [], reader: [], 'not-coming': [] };
  if (!notificationId) return summary;
  const { results } = await env.DB.prepare(
    'SELECT username, choice FROM rsvps WHERE notification_id = ? ORDER BY answered_at'
  ).bind(notificationId).all();
  (results || []).forEach((row) => {
    if (summary[row.choice]) summary[row.choice].push(row.username);
  });
  return summary;
}

// ---------- Auth ----------

async function handleRegister(request, env) {
  const body = await readJson(request);
  const username = String((body && body.username) || '').trim();
  const password = String((body && body.password) || '');
  if (username.length < 2) return errorJson(request, env, 400, 'שם המשתמש חייב להיות באורך 2 תווים לפחות.');
  if (password.length < 8) return errorJson(request, env, 400, 'הסיסמה חייבת להיות באורך 8 תווים לפחות.');
  if (!env.JWT_SECRET) return errorJson(request, env, 500, 'השרת לא הוגדר עד הסוף: חסר JWT_SECRET.');

  const existing = await env.DB.prepare(
    'SELECT id, username, password_hash, role, permissions FROM users WHERE username = ?'
  ).bind(username).first();

  const passwordHash = await hashPassword(password);
  if (existing) {
    // מנהל שמונה מראש בלי סיסמה יכול להשלים הרשמה עם אותו שם.
    if (existing.password_hash) {
      return errorJson(request, env, 409, 'שם המשתמש כבר תפוס. נסו להתחבר או בחרו שם אחר.');
    }
    await env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .bind(passwordHash, existing.id).run();
    const user = effectiveUser(existing, env);
    return json(request, env, { token: await issueToken(user, env), me: user });
  }

  const role = username === env.OWNER_USERNAME ? 'owner' : 'user';
  const permissions = role === 'owner'
    ? Object.fromEntries(PERMISSION_KEYS.map((key) => [key, true]))
    : parsePermissions('{}');
  const inserted = await env.DB.prepare(
    'INSERT INTO users (username, password_hash, role, permissions) VALUES (?, ?, ?, ?) RETURNING id'
  ).bind(username, passwordHash, role, JSON.stringify(permissions)).first();
  const user = { id: inserted.id, username, role, permissions };
  return json(request, env, { token: await issueToken(user, env), me: user }, 201);
}

async function handleLogin(request, env) {
  const body = await readJson(request);
  const username = String((body && body.username) || '').trim();
  const password = String((body && body.password) || '');
  if (!env.JWT_SECRET) return errorJson(request, env, 500, 'השרת לא הוגדר עד הסוף: חסר JWT_SECRET.');
  const row = await env.DB.prepare(
    'SELECT id, username, password_hash, role, permissions FROM users WHERE username = ?'
  ).bind(username).first();
  if (!row || !row.password_hash || !(await verifyPassword(password, row.password_hash))) {
    return errorJson(request, env, 401, 'שם משתמש או סיסמה אינם נכונים.');
  }
  const user = effectiveUser(row, env);
  return json(request, env, { token: await issueToken(user, env), me: user });
}

// ---------- State ----------

async function handleState(request, env, user) {
  const showRow = await env.DB.prepare('SELECT * FROM shows WHERE id = 1').first();
  const { results: participantRows } = await env.DB.prepare(
    'SELECT * FROM participants ORDER BY sort_order, name'
  ).all();
  const notificationRow = await latestNotification(env);

  const notification = notificationRow
    ? {
      id: notificationRow.id,
      title: notificationRow.title,
      question: notificationRow.question,
      dateISO: notificationRow.show_date_iso,
      location: notificationRow.location,
      createdAt: notificationRow.created_at,
    }
    : null;

  let myRsvp = null;
  if (user && notification) {
    const row = await env.DB.prepare(
      'SELECT choice FROM rsvps WHERE notification_id = ? AND username = ?'
    ).bind(notification.id, user.username).first();
    myRsvp = row ? row.choice : null;
  }

  const isManagerOrOwner = user && (user.role === 'owner' || user.role === 'manager');
  const summary = isManagerOrOwner && notification
    ? await rsvpSummary(env, notification.id)
    : null;

  // לבעלים בלבד: רשימת המנהלים וההרשאות שלהם, למסך ניהול ההרשאות.
  let managers = null;
  if (user && user.role === 'owner') {
    managers = {};
    const { results } = await env.DB.prepare(
      "SELECT username, permissions FROM users WHERE role = 'manager' ORDER BY username"
    ).all();
    (results || []).forEach((row) => {
      managers[row.username] = parsePermissions(row.permissions);
    });
  }

  return json(request, env, {
    show: showRow
      ? {
        title: showRow.title,
        dateISO: showRow.date_iso,
        location: showRow.location,
        note: showRow.note,
        ticketsUrl: showRow.tickets_url,
      }
      : null,
    participants: (participantRows || []).map((row) => mapParticipant(request, row)),
    notification,
    myRsvp,
    rsvpSummary: summary,
    managers,
    me: user
      ? { username: user.username, role: user.role, permissions: user.permissions }
      : null,
  });
}

// ---------- Show + push ----------

async function sendPushToAll(env, payload) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return { sent: 0, removed: 0, skipped: 'VAPID לא הוגדר' };
  }
  const { results } = await env.DB.prepare(
    'SELECT endpoint, subscription FROM push_subscriptions'
  ).all();
  let sent = 0;
  let removed = 0;
  await Promise.allSettled((results || []).map(async (row) => {
    let subscription;
    try {
      subscription = JSON.parse(row.subscription);
    } catch (e) {
      return;
    }
    const result = await sendWebPush(subscription, payload, {
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: env.VAPID_SUBJECT || 'mailto:',
    });
    if (result.gone) {
      removed += 1;
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?')
        .bind(row.endpoint).run();
    } else if (result.status >= 200 && result.status < 300) {
      sent += 1;
    }
  }));
  return { sent, removed };
}

async function handlePutShow(request, env, user) {
  if (!user) return errorJson(request, env, 401, 'צריך להתחבר כדי לעדכן את המופע.');
  if (!can(user, 'editShow')) return errorJson(request, env, 403, 'אין לך הרשאה לעדכן את המופע.');
  const body = await readJson(request);
  const input = (body && body.show) || body || {};
  const title = String(input.title || 'מופע SPOKEN').trim() || 'מופע SPOKEN';
  const dateISO = String(input.dateISO || input.date_iso || '').trim();
  const location = String(input.location || '').trim();
  const note = String(input.note || '');
  const ticketsUrl = String(input.ticketsUrl || input.tickets_url || '');
  if (!dateISO || Number.isNaN(Date.parse(dateISO))) {
    return errorJson(request, env, 400, 'תאריך המופע אינו תקין.');
  }
  if (!location) return errorJson(request, env, 400, 'יש להזין מיקום למופע.');

  const previous = await env.DB.prepare('SELECT * FROM shows WHERE id = 1').first();
  const dateChanged = !previous || previous.date_iso !== dateISO;

  await env.DB.prepare(
    `INSERT INTO shows (id, title, date_iso, location, note, tickets_url)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET title = excluded.title, date_iso = excluded.date_iso,
       location = excluded.location, note = excluded.note, tickets_url = excluded.tickets_url`
  ).bind(title, dateISO, location, note, ticketsUrl).run();

  let notification = null;
  let push = null;
  if (dateChanged) {
    // מועד חדש: הבית מתנקה — הליינאפ מתאפס, המשתתפים והסרטונים
    // נשארים בלשונית המשתתפים, ונוצרת התראה עם שאלת הגעה.
    await env.DB.prepare('UPDATE participants SET in_next_show = 0').run();
    notification = {
      id: `show-${dateISO}`,
      title: 'נקבע מועד חדש ל-SPOKEN 🎤',
      question: 'האם אתה בעניין להגיע?',
      dateISO,
      location,
    };
    await env.DB.prepare(
      `INSERT INTO notifications (id, show_date_iso, title, question, location)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title = excluded.title,
         question = excluded.question, location = excluded.location`
    ).bind(notification.id, dateISO, notification.title, notification.question, location).run();

    push = await sendPushToAll(env, {
      title: notification.title,
      body: `${location} · ${notification.question} סמן באפליקציה: קהל או מקריא שירה.`,
      url: '/?rsvp=1',
    });
  }

  return json(request, env, {
    show: { title, dateISO, location, note, ticketsUrl },
    dateChanged,
    notification,
    push,
  });
}

// ---------- Participants ----------

async function handlePutParticipants(request, env, user) {
  if (!user) return errorJson(request, env, 401, 'צריך להתחבר כדי לערוך משתתפים.');
  if (!can(user, 'editParticipants')) return errorJson(request, env, 403, 'אין לך הרשאה לערוך משתתפים.');
  const body = await readJson(request);
  const list = Array.isArray(body) ? body : (body && body.participants);
  if (!Array.isArray(list)) return errorJson(request, env, 400, 'יש לשלוח רשימת משתתפים.');

  const ids = new Set();
  const usernames = new Set();
  for (const p of list) {
    const name = String((p && p.name) || '').trim();
    const username = String((p && p.username) || name).trim();
    const id = String((p && p.id) || '');
    if (!id || name.length < 2 || username.length < 2) {
      return errorJson(request, env, 400, 'לכל משתתף חייבים להיות מזהה, שם ושם משתמש תקינים.');
    }
    if (ids.has(id)) return errorJson(request, env, 400, `מזהה משתתף כפול: ${id}`);
    if (usernames.has(username)) return errorJson(request, env, 400, `שם המשתמש ${username} מופיע פעמיים.`);
    ids.add(id);
    usernames.add(username);
    if (p.videos !== undefined && !Array.isArray(p.videos)) {
      return errorJson(request, env, 400, `הסרטונים של ${name} אינם תקינים.`);
    }
  }

  const { results: existingRows } = await env.DB.prepare(
    'SELECT id, photo_key, videos FROM participants'
  ).all();
  const existingById = new Map((existingRows || []).map((row) => [row.id, row]));

  const statements = [env.DB.prepare('DELETE FROM participants')];
  list.forEach((p, index) => {
    const name = String(p.name).trim();
    const username = String(p.username || name).trim();
    const existing = existingById.get(String(p.id));
    const photoKey = p.photoKey !== undefined ? p.photoKey : (existing ? existing.photo_key : null);
    const videos = (p.videos || []).map((v) => ({
      id: String(v.id),
      title: String(v.title || 'ביצוע'),
      url: v.url || null,
      ...(v.key ? { key: v.key } : {}),
    }));
    statements.push(env.DB.prepare(
      `INSERT INTO participants (id, name, username, style, photo_key, in_next_show, videos, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      String(p.id), name, username,
      String(p.style || 'ספוקן וורד'),
      photoKey || null,
      p.inNextShow ? 1 : 0,
      JSON.stringify(videos),
      index + 1
    ));
  });
  await env.DB.batch(statements);

  const { results } = await env.DB.prepare(
    'SELECT * FROM participants ORDER BY sort_order, name'
  ).all();
  return json(request, env, {
    participants: (results || []).map((row) => mapParticipant(request, row)),
  });
}

// ---------- Media (R2) ----------

function extensionFor(file) {
  const fromName = String(file.name || '').split('.').pop();
  if (fromName && /^[a-z0-9]{2,5}$/i.test(fromName)) return fromName.toLowerCase();
  const type = String(file.type || '');
  if (type === 'image/jpeg') return 'jpg';
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  if (type === 'video/mp4') return 'mp4';
  if (type === 'video/quicktime') return 'mov';
  if (type === 'video/webm') return 'webm';
  return 'bin';
}

async function handleUploadMedia(request, env, user) {
  if (!user) return errorJson(request, env, 401, 'צריך להתחבר כדי להעלות תמונה או סרטון.');
  const participant = await env.DB.prepare(
    'SELECT * FROM participants WHERE username = ?'
  ).bind(user.username).first();
  if (!participant) {
    return errorJson(request, env, 404, 'לא נמצא משתתף עם שם המשתמש שלך. בקש מהמנהל להוסיף אותך כמשתתף.');
  }

  let form;
  try {
    form = await request.formData();
  } catch (e) {
    return errorJson(request, env, 400, 'הבקשה חייבת להיות multipart עם קובץ.');
  }
  const kind = String(form.get('kind') || '');
  const title = String(form.get('title') || '').trim();
  const file = form.get('file');
  if (kind !== 'photo' && kind !== 'video') {
    return errorJson(request, env, 400, 'סוג המדיה חייב להיות photo או video.');
  }
  if (!file || typeof file.arrayBuffer !== 'function') {
    return errorJson(request, env, 400, 'לא צורף קובץ.');
  }
  const contentType = String(file.type || '');
  if (kind === 'photo' && !contentType.startsWith('image/')) {
    return errorJson(request, env, 400, 'תמונת פרופיל חייבת להיות קובץ תמונה.');
  }
  if (kind === 'video' && !contentType.startsWith('video/')) {
    return errorJson(request, env, 400, 'הקובץ חייב להיות סרטון.');
  }
  const maxBytes = kind === 'photo' ? 10 * 1024 * 1024 : 100 * 1024 * 1024;
  if (file.size > maxBytes) {
    return errorJson(request, env, 413, kind === 'photo'
      ? 'התמונה גדולה מדי (עד 10MB).'
      : 'הסרטון גדול מדי (עד 100MB).');
  }

  if (!env.MEDIA) {
    return errorJson(request, env, 501, 'אחסון המדיה בשרת עדיין לא מופעל.');
  }
  const random = [...crypto.getRandomValues(new Uint8Array(6))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  const key = `participants/${encodeURIComponent(user.username)}/${kind}-${Date.now()}-${random}.${extensionFor(file)}`;
  await env.MEDIA.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: contentType || 'application/octet-stream' },
  });

  if (kind === 'photo') {
    await env.DB.prepare('UPDATE participants SET photo_key = ? WHERE id = ?')
      .bind(key, participant.id).run();
  } else {
    let videos = [];
    try { videos = JSON.parse(participant.videos || '[]'); } catch (e) { videos = []; }
    videos = [{
      id: `v-${Date.now()}`,
      title: title || 'ביצוע חדש',
      url: null,
      key,
    }, ...(Array.isArray(videos) ? videos : [])];
    await env.DB.prepare('UPDATE participants SET videos = ? WHERE id = ?')
      .bind(JSON.stringify(videos), participant.id).run();
  }

  const updated = await env.DB.prepare('SELECT * FROM participants WHERE id = ?')
    .bind(participant.id).first();
  return json(request, env, { participant: mapParticipant(request, updated) }, 201);
}

async function handleGetMedia(request, env, pathname) {
  if (!env.MEDIA) return errorJson(request, env, 404, 'הקובץ לא נמצא.');
  const rawKey = pathname.slice('/media/'.length);
  let decodedKey = rawKey;
  try { decodedKey = decodeURIComponent(rawKey); } catch (e) { /* נשארים עם הגולמי */ }
  const encodedKey = decodedKey.split('/').map(encodeURIComponent).join('/');
  const candidates = [...new Set([rawKey, decodedKey, encodedKey])];
  for (const key of candidates) {
    const object = await env.MEDIA.get(key);
    if (object) {
      const headers = new Headers(corsHeaders(request, env));
      object.writeHttpMetadata(headers);
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      if (object.httpEtag) headers.set('ETag', object.httpEtag);
      return new Response(object.body, { headers });
    }
  }
  return errorJson(request, env, 404, 'הקובץ לא נמצא.');
}

// ---------- RSVP ----------

async function handleRsvp(request, env, user) {
  if (!user) return errorJson(request, env, 401, 'צריך להתחבר כדי לאשר הגעה.');
  const body = await readJson(request);
  const choice = String((body && body.choice) || '');
  if (!RSVP_CHOICES.includes(choice)) {
    return errorJson(request, env, 400, 'יש לבחור: מגיע כקהל, מגיע להקריא שירה, או לא מגיע.');
  }
  const notification = await latestNotification(env);
  if (!notification) return errorJson(request, env, 404, 'אין כרגע מופע חדש לאישור הגעה.');
  await env.DB.prepare(
    `INSERT INTO rsvps (notification_id, username, choice, answered_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(notification_id, username)
     DO UPDATE SET choice = excluded.choice, answered_at = excluded.answered_at`
  ).bind(notification.id, user.username, choice).run();
  return json(request, env, {
    myRsvp: choice,
    rsvpSummary: (user.role === 'owner' || user.role === 'manager')
      ? await rsvpSummary(env, notification.id)
      : null,
  });
}

// ---------- Push subscriptions ----------

async function handleSubscribe(request, env, user) {
  if (!user) return errorJson(request, env, 401, 'צריך להתחבר כדי להפעיל התראות.');
  const body = await readJson(request);
  const subscription = (body && body.subscription) || body;
  const endpoint = String((subscription && subscription.endpoint) || '');
  const keys = (subscription && subscription.keys) || {};
  if (!endpoint.startsWith('https://') || !keys.p256dh || !keys.auth) {
    return errorJson(request, env, 400, 'מנוי ההתראות אינו תקין.');
  }
  await env.DB.prepare(
    `INSERT INTO push_subscriptions (endpoint, username, subscription)
     VALUES (?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET username = excluded.username,
       subscription = excluded.subscription`
  ).bind(endpoint, user.username, JSON.stringify(subscription)).run();
  return json(request, env, { ok: true }, 201);
}

async function handleUnsubscribe(request, env, user) {
  if (!user) return errorJson(request, env, 401, 'צריך להתחבר כדי לבטל התראות.');
  const body = await readJson(request);
  const endpoint = String((body && body.endpoint) || '');
  if (!endpoint) return errorJson(request, env, 400, 'חסר endpoint של המנוי.');
  await env.DB.prepare(
    'DELETE FROM push_subscriptions WHERE endpoint = ? AND username = ?'
  ).bind(endpoint, user.username).run();
  return json(request, env, { ok: true });
}

// ---------- Managers (owner only) ----------

async function handlePutManagers(request, env, user) {
  if (!user) return errorJson(request, env, 401, 'צריך להתחבר כדי לנהל הרשאות.');
  if (user.role !== 'owner') {
    return errorJson(request, env, 403, 'רק מחבר האפליקציה (מנהל־העל) מגדיר הרשאות של אנשים.');
  }
  const body = await readJson(request);
  const managers = (body && body.managers) || {};
  if (!managers || typeof managers !== 'object' || Array.isArray(managers)) {
    return errorJson(request, env, 400, 'יש לשלוח מפת מנהלים: {שם משתמש: הרשאות}.');
  }

  const statements = [
    env.DB.prepare(
      "UPDATE users SET role = 'user', permissions = '{}' WHERE role = 'manager'"
    ),
  ];
  const result = {};
  for (const [rawUsername, rawPermissions] of Object.entries(managers)) {
    const username = String(rawUsername).trim();
    if (username.length < 2) return errorJson(request, env, 400, 'שם מנהל אינו תקין.');
    if (username === env.OWNER_USERNAME) {
      return errorJson(request, env, 400, 'למחבר האפליקציה יש תמיד את כל ההרשאות.');
    }
    const permissions = {};
    PERMISSION_KEYS.forEach((key) => {
      permissions[key] = !rawPermissions || rawPermissions[key] === undefined
        ? true
        : rawPermissions[key] === true;
    });
    result[username] = permissions;
    statements.push(env.DB.prepare(
      `INSERT INTO users (username, password_hash, role, permissions)
       VALUES (?, NULL, 'manager', ?)
       ON CONFLICT(username) DO UPDATE SET role = 'manager',
         permissions = excluded.permissions`
    ).bind(username, JSON.stringify(permissions)));
  }
  await env.DB.batch(statements);
  return json(request, env, { managers: result });
}

// ---------- Auditions ----------

function normalizeIsraeliPhone(raw) {
  let phone = String(raw || '').replace(/[\s-]/g, '');
  if (phone.startsWith('+972')) phone = `0${phone.slice(4)}`;
  if (phone.startsWith('972')) phone = `0${phone.slice(3)}`;
  return phone;
}

async function handleAudition(request, env) {
  const body = await readJson(request);
  const name = String((body && body.name) || '').trim();
  const phone = normalizeIsraeliPhone(body && body.phone);
  const style = String((body && body.style) || '').trim();
  const about = String((body && body.about) || '').trim();
  if (name.length < 2) return errorJson(request, env, 400, 'יש להזין שם מלא.');
  if (!/^0(5\d|[23489])\d{7}$/.test(phone)) {
    return errorJson(request, env, 400, 'מספר הטלפון אינו תקין. הזינו מספר ישראלי, למשל 050-1234567.');
  }
  if (!style) return errorJson(request, env, 400, 'יש להזין סגנון.');
  const inserted = await env.DB.prepare(
    'INSERT INTO auditions (name, phone, style, about) VALUES (?, ?, ?, ?) RETURNING id'
  ).bind(name, phone, style, about).first();
  return json(request, env, { ok: true, id: inserted.id }, 201);
}

// ---------- Router ----------

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method;

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    try {
      if (method === 'GET' && pathname.startsWith('/media/')) {
        return await handleGetMedia(request, env, pathname);
      }
      if (method === 'GET' && pathname === '/api/health') {
        return json(request, env, { ok: true, service: 'spoken-api' });
      }
      if (method === 'POST' && pathname === '/api/auth/register') {
        return await handleRegister(request, env);
      }
      if (method === 'POST' && pathname === '/api/auth/login') {
        return await handleLogin(request, env);
      }
      if (method === 'GET' && pathname === '/api/push/vapid-public-key') {
        return json(request, env, { publicKey: env.VAPID_PUBLIC_KEY || '' });
      }
      if (method === 'POST' && pathname === '/api/auditions') {
        return await handleAudition(request, env);
      }

      const user = await authenticate(request, env);

      if (method === 'GET' && pathname === '/api/state') {
        return await handleState(request, env, user);
      }
      if (method === 'GET' && pathname === '/api/me') {
        if (!user) return errorJson(request, env, 401, 'לא מחובר.');
        return json(request, env, {
          me: { username: user.username, role: user.role, permissions: user.permissions },
        });
      }
      if (method === 'PUT' && pathname === '/api/show') {
        return await handlePutShow(request, env, user);
      }
      if (method === 'PUT' && pathname === '/api/participants') {
        return await handlePutParticipants(request, env, user);
      }
      if (method === 'POST' && pathname === '/api/participants/me/media') {
        return await handleUploadMedia(request, env, user);
      }
      if (method === 'POST' && pathname === '/api/rsvp') {
        return await handleRsvp(request, env, user);
      }
      if (method === 'POST' && pathname === '/api/push/subscribe') {
        return await handleSubscribe(request, env, user);
      }
      if (method === 'DELETE' && pathname === '/api/push/subscribe') {
        return await handleUnsubscribe(request, env, user);
      }
      if (method === 'GET' && pathname === '/api/users') {
        // רשימת כל האנשים הרשומים, לבעלים בלבד, כדי לסמן מנהלים.
        if (!user) return errorJson(request, env, 401, 'לא מחובר.');
        if (user.role !== 'owner') return errorJson(request, env, 403, 'רק מחבר האפליקציה רואה את כל האנשים.');
        const rows = await env.DB.prepare(
          'SELECT username, role, permissions, created_at FROM users ORDER BY created_at ASC'
        ).all();
        return json(request, env, {
          users: (rows.results || []).map((row) => ({
            username: row.username,
            role: row.role,
            permissions: parsePermissions(row.permissions),
            createdAt: row.created_at,
          })),
        });
      }
      if (method === 'PUT' && pathname === '/api/managers') {
        return await handlePutManagers(request, env, user);
      }

      return errorJson(request, env, 404, 'הנתיב לא נמצא.');
    } catch (err) {
      return errorJson(request, env, 500, 'תקלה בשרת. נסו שוב בעוד רגע.');
    }
  },
};
