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
