// בדיקות ללוגיקת המופע והספירה לאחור. הרצה: npm test
import assert from 'node:assert';
import {
  countdownText,
  formatShowDate,
  isShowPast,
  validateShowInput,
  showDateToInputs,
} from '../lib/show.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓ ' + name);
}

const now = new Date('2026-12-28T19:00:00');

check('ספירה לאחור למופע בעתיד', () => {
  assert.equal(countdownText('2026-12-30T20:30:00', now), '2 ימים | 01:30:00');
});

check('ספירה לאחור באותו יום', () => {
  assert.equal(countdownText('2026-12-28T20:30:00', now), '01:30:00');
});

check('מופע שעבר מחזיר null ולא נתקע', () => {
  assert.equal(countdownText('2026-06-18T20:30:00', now), null);
  assert.equal(isShowPast('2026-06-18T20:30:00', now), true);
});

check('תאריך לא תקין מטופל', () => {
  assert.equal(countdownText('לא-תאריך', now), null);
  assert.equal(formatShowDate('לא-תאריך'), '');
});

check('עיצוב תאריך בעברית', () => {
  assert.equal(formatShowDate('2027-01-05T20:30:00'), '05/01/2027 בשעה 20:30');
});

check('עריכת מופע תקינה מתקבלת', () => {
  const future = new Date(Date.now() + 30 * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${pad(future.getDate())}/${pad(future.getMonth() + 1)}/${future.getFullYear()}`;
  const result = validateShowInput(dateStr, '20:30', 'מועדון הופעות, תל אביב');
  assert.equal(result.ok, true);
  assert.match(result.dateISO, /T20:30:00$/);
});

check('עריכת מופע בעבר נדחית', () => {
  assert.equal(validateShowInput('18/06/2026', '20:30', 'תל אביב').ok, false);
});

check('תאריך שלא קיים נדחה', () => {
  assert.equal(validateShowInput('31/02/2027', '20:30', 'תל אביב').ok, false);
});

check('פורמט שגוי ומיקום ריק נדחים', () => {
  assert.equal(validateShowInput('2027-01-05', '20:30', 'תל אביב').ok, false);
  assert.equal(validateShowInput('05/01/2027', '8pm', 'תל אביב').ok, false);
  const future = new Date(Date.now() + 30 * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${pad(future.getDate())}/${pad(future.getMonth() + 1)}/${future.getFullYear()}`;
  assert.equal(validateShowInput(dateStr, '20:30', '   ').ok, false);
});

check('המרה לשדות עריכה וחזרה', () => {
  const inputs = showDateToInputs('2027-01-05T20:30:00');
  assert.deepEqual(inputs, { dateStr: '05/01/2027', timeStr: '20:30' });
});

console.log(`\n${passed} checks passed`);

// --- הרשאות: אלחי מחבר ומנהל־על, מנהלים מוגבלים ---
import {
  roleForUser, can, canUser, validateAddManager, validateRemoveManager,
  validateSetPersonPermissions, permissionsForUser, OWNER_USERNAME,
} from '../lib/permissions.js';

check('אלחי הוא מחבר האפליקציה ומנהל־על עם כל ההרשאות', () => {
  assert.equal(OWNER_USERNAME, 'אלחי');
  assert.equal(roleForUser('אלחי', []), 'owner');
  for (const action of ['editShow', 'editContent', 'editParticipants', 'editVideos', 'deleteContent', 'manageManagers']) {
    assert.equal(can('owner', action), true, action);
  }
});

check('מנהל עורך מופע/תוכן/סרטונים אבל לא ממנה מנהלים', () => {
  assert.equal(roleForUser('דנה', ['דנה']), 'manager');
  assert.equal(canUser('דנה', ['דנה'], 'editShow'), true);
  assert.equal(canUser('דנה', ['דנה'], 'editVideos'), true);
  assert.equal(canUser('דנה', ['דנה'], 'manageManagers'), false);
  assert.equal(canUser('דנה', ['דנה'], 'deleteContent'), false);
});

check('אורח ומשתמש רגיל צופים בלבד', () => {
  assert.equal(roleForUser(null, []), 'guest');
  assert.equal(roleForUser('יוסי', []), 'user');
  assert.equal(can('guest', 'view'), true);
  assert.equal(can('guest', 'editShow'), false);
  assert.equal(can('user', 'editContent'), false);
});

check('רק מנהל־העל ממנה ומסיר מנהלים', () => {
  assert.equal(validateAddManager('דנה', ['דנה'], 'יוסי').ok, false);
  const added = validateAddManager('אלחי', [], 'דנה');
  assert.equal(added.ok, true);
  assert.equal(added.managers['דנה'].editShow, true);
  assert.equal(validateAddManager('אלחי', ['דנה'], 'דנה').ok, false);
  assert.equal(validateAddManager('אלחי', [], 'אלחי').ok, false);
  assert.equal(validateRemoveManager('דנה', ['דנה'], 'דנה').ok, false);
  assert.deepEqual(validateRemoveManager('אלחי', ['דנה'], 'דנה').managers, {});
  assert.equal(validateRemoveManager('אלחי', [], 'אלחי').ok, false);
});

check('עריכת מופע עם כותרת, תיאור וקישור כרטיסים', () => {
  const future = new Date(Date.now() + 30 * 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${pad(future.getDate())}/${pad(future.getMonth() + 1)}/${future.getFullYear()}`;
  const ok = validateShowInput(dateStr, '21:00', 'בית היוצר, תל אביב', {
    title: 'מופע חדש', note: 'דלתות 20:00', ticketsUrl: 'https://example.com/tickets',
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.title, 'מופע חדש');
  assert.equal(ok.ticketsUrl, 'https://example.com/tickets');
  assert.equal(validateShowInput(dateStr, '21:00', 'תל אביב', { ticketsUrl: 'לא-קישור' }).ok, false);
});

console.log(`\n${passed} checks passed (כולל הרשאות)`);


check('אלחי מגדיר הרשאות לכל אדם; מנהל לא משנה הרשאות', () => {
  const people = { 'דנה': { editShow: true, editContent: true, editParticipants: true, editVideos: true } };
  const changed = validateSetPersonPermissions('אלחי', people, 'דנה', { editShow: false, editVideos: false });
  assert.equal(changed.ok, true);
  assert.equal(canUser('דנה', changed.managers, 'editShow'), false);
  assert.equal(canUser('דנה', changed.managers, 'editContent'), true);
  assert.equal(permissionsForUser('דנה', changed.managers).editVideos, false);
  // מנהל עצמו לא יכול לשנות הרשאות, וגם לא של אחרים
  assert.equal(validateSetPersonPermissions('דנה', changed.managers, 'דנה', { editShow: true }).ok, false);
  // אי אפשר לצמצם את אלחי
  assert.equal(validateSetPersonPermissions('אלחי', people, 'אלחי', { editShow: false }).ok, false);
  // משתמש רגיל לא רואה עריכת מופע
  assert.equal(canUser('יוסי', changed.managers, 'editShow'), false);
  assert.equal(canUser(null, changed.managers, 'editShow'), false);
});

console.log(`\n${passed} checks passed (סופי)`);
