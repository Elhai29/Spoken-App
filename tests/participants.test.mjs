// בדיקות משתתפים: תמונת פרופיל, סרטונים אישיים ומופע קרוב. הרצה: npm test
import assert from 'node:assert';
import {
  normalizeParticipants,
  nextShowParticipants,
  isOwnParticipant,
  applyOwnParticipantPatch,
  createParticipant,
} from '../lib/participants.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓ ' + name);
}

const defaults = [
  { id: '1', name: 'אלחי', username: 'אלחי', style: 'שירה', photoUri: null, inNextShow: true, videos: [] },
  { id: '2', name: 'דנה', username: 'דנה', style: 'ספוקן', photoUri: null, inNextShow: true, videos: [] },
  { id: '3', name: 'יוסי', username: 'יוסי', style: 'ראפ', photoUri: null, inNextShow: false, videos: [] },
];

check('משתתף חדש מקבל תמונת פרופיל ריקה וסרטונים ריקים', () => {
  const p = createParticipant({ name: 'נועה', style: 'שירה', inNextShow: true });
  assert.equal(p.photoUri, null);
  assert.deepEqual(p.videos, []);
  assert.equal(p.username, 'נועה');
  assert.equal(p.inNextShow, true);
});

check('מסך הבית מציג רק את משתתפי המופע הקרוב, לא את כולם', () => {
  const lineup = nextShowParticipants(defaults);
  assert.deepEqual(lineup.map((p) => p.name), ['אלחי', 'דנה']);
});

check('נתונים ישנים בלי שדות חדשים מקבלים ברירות מחדל', () => {
  const old = [{ id: '1', name: 'אלחי', style: 'שירה', videos: [] }, { id: '3', name: 'יוסי', style: 'ראפ', videos: [] }];
  const normalized = normalizeParticipants(old, defaults);
  assert.equal(normalized[0].inNextShow, true);
  assert.equal(normalized[1].inNextShow, false);
  assert.equal(normalized[0].photoUri, null);
});

check('משתתף מזוהה לפי שם משתמש או שם', () => {
  assert.equal(isOwnParticipant('דנה', defaults[1]), true);
  assert.equal(isOwnParticipant('יוסי', defaults[1]), false);
  assert.equal(isOwnParticipant(null, defaults[1]), false);
});

check('משתתף מעדכן תמונה וסרטונים של עצמו בלבד', () => {
  const result = applyOwnParticipantPatch(defaults, 'דנה', '2', {
    photoUri: 'file:///dana.jpg',
    videos: [{ id: 'v9', title: 'חדש', url: 'file:///v.mp4' }],
    name: 'שם אחר',
    inNextShow: false,
  });
  assert.equal(result.ok, true);
  const dana = result.participants.find((p) => p.id === '2');
  assert.equal(dana.photoUri, 'file:///dana.jpg');
  assert.equal(dana.videos.length, 1);
  assert.equal(dana.name, 'דנה');
  assert.equal(dana.inNextShow, true);
});

check('משתתף לא יכול לעדכן מישהו אחר', () => {
  const result = applyOwnParticipantPatch(defaults, 'יוסי', '2', { photoUri: 'x' });
  assert.equal(result.ok, false);
  assert.equal(result.participants.find((p) => p.id === '2').photoUri, null);
});

console.log(`\n${passed} participant checks passed`);

import { resetForNewShow } from '../lib/participants.js';
check('מועד חדש מנקה את הבית ומשאיר משתתפים וסרטונים בלשונית', () => {
  const withVideos = defaults.map((p) => p.id === '2'
    ? { ...p, videos: [{ id: 'v2', title: 'שירת רחוב', url: null }] } : p);
  const reset = resetForNewShow(withVideos, [{ id: 'local-1', title: 'ביצוע חדש', url: 'file:///a.mp4' }], 'אלחי');
  assert.equal(reset.length, 3);
  assert.equal(reset.every((p) => p.inNextShow === false), true);
  assert.equal(reset.find((p) => p.id === '2').videos.length, 1);
  assert.equal(reset.find((p) => p.id === '1').videos[0].url, 'file:///a.mp4');
});
console.log('✓ reset-for-new-show check passed');
