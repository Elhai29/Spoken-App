// בדיקות התראות מועד חדש ואישורי הגעה. הרצה: npm test
import assert from 'node:assert';
import {
  createShowNotification,
  answerRsvp,
  myRsvp,
  summarizeRsvps,
} from '../lib/notifications.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓ ' + name);
}

const show = { title: 'מופע SPOKEN', dateISO: '2027-01-15T20:30:00', location: 'תל אביב' };

check('מועד חדש יוצר התראה עם שאלת הגעה', () => {
  const n = createShowNotification(show);
  assert.equal(n.question, 'האם אתה בעניין להגיע?');
  assert.equal(n.dateISO, show.dateISO);
  assert.equal(n.location, 'תל אביב');
});

check('נרשם מסמן קהל או מקריא שירה, ואפשר לשנות', () => {
  const n = createShowNotification(show);
  let r = answerRsvp({}, n.id, 'דנה', 'reader');
  assert.equal(r.ok, true);
  assert.equal(myRsvp(r.rsvps, n.id, 'דנה'), 'reader');
  r = answerRsvp(r.rsvps, n.id, 'דנה', 'audience');
  assert.equal(myRsvp(r.rsvps, n.id, 'דנה'), 'audience');
});

check('אורח או בחירה לא תקינה לא נשמרים', () => {
  const n = createShowNotification(show);
  assert.equal(answerRsvp({}, n.id, '', 'audience').ok, false);
  assert.equal(answerRsvp({}, n.id, 'דנה', 'maybe').ok, false);
});

check('סיכום למנהל מפריד קהל, מקריאים ולא מגיעים', () => {
  const n = createShowNotification(show);
  let rsvps = {};
  rsvps = answerRsvp(rsvps, n.id, 'אלחי', 'reader').rsvps;
  rsvps = answerRsvp(rsvps, n.id, 'דנה', 'audience').rsvps;
  rsvps = answerRsvp(rsvps, n.id, 'יוסי', 'not-coming').rsvps;
  const s = summarizeRsvps(rsvps, n.id);
  assert.deepEqual(s.reader, ['אלחי']);
  assert.deepEqual(s.audience, ['דנה']);
  assert.deepEqual(s['not-coming'], ['יוסי']);
});

console.log(`\n${passed} notification checks passed`);
