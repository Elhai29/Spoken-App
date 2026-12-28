// בדיקות "הוספה למסך הבית": אייקוני לוגו, manifest ותגיות אייפון.
// הרצה: npm test
import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { injectPwaHead } from '../scripts/inject-pwa-head.mjs';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('✓ ' + name);
}

function pngSize(file) {
  const buf = readFileSync(file);
  assert.equal(buf.subarray(1, 4).toString(), 'PNG', file + ' אינו PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

check('apple-touch-icon 180x180 קיים מהלוגו', () => {
  assert.deepEqual(pngSize('public/icons/apple-touch-icon.png'), [180, 180]);
  assert.deepEqual(pngSize('public/icons/apple-touch-icon-167.png'), [167, 167]);
  assert.deepEqual(pngSize('public/icons/apple-touch-icon-152.png'), [152, 152]);
});

check('אייקוני manifest 192/512/maskable', () => {
  assert.deepEqual(pngSize('public/icons/icon-192.png'), [192, 192]);
  assert.deepEqual(pngSize('public/icons/icon-512.png'), [512, 512]);
  assert.deepEqual(pngSize('public/icons/icon-maskable-512.png'), [512, 512]);
});

check('manifest תקין עם שם SPOKEN IL', () => {
  const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  assert.equal(m.name, 'SPOKEN IL');
  assert.equal(m.short_name, 'SPOKEN IL');
  assert.equal(m.display, 'standalone');
  assert.equal(m.theme_color, '#0A0A12');
  assert.ok(m.icons.some((i) => i.sizes === '192x192'));
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const icon of m.icons) {
    assert.ok(existsSync('public' + icon.src), 'חסר קובץ אייקון: ' + icon.src);
  }
});

check('הזרקת תגיות אייפון ל־HTML', () => {
  const out = injectPwaHead('<html><head><title>spoken IL</title></head><body></body></html>');
  assert.ok(out.includes('rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png"'));
  assert.ok(out.includes('name="apple-mobile-web-app-capable" content="yes"'));
  assert.ok(out.includes('name="apple-mobile-web-app-title" content="SPOKEN IL"'));
  assert.ok(out.includes('name="apple-mobile-web-app-status-bar-style"'));
  assert.ok(out.includes('name="theme-color" content="#0A0A12"'));
  assert.ok(out.includes('rel="manifest" href="/manifest.webmanifest"'));
  // הזרקה שנייה לא מכפילה
  assert.equal(injectPwaHead(out), out);
});

console.log(`\n${passed} בדיקות מסך הבית עברו`);
