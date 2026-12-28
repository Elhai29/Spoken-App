#!/usr/bin/env node
// יצירת זוג מפתחות VAPID להתראות Push.
// הרצה: node scripts/generate-vapid.mjs
// המפתח הפרטי מודפס למסך בלבד ולא נשמר בשום קובץ —
// מעתיקים אותו ישר לפקודת wrangler secret put, ולא שולחים בצ'אט.
import { generateKeyPairSync } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const publicJwk = publicKey.export({ format: 'jwk' });
const privateJwk = privateKey.export({ format: 'jwk' });

const x = Buffer.from(publicJwk.x, 'base64url');
const y = Buffer.from(publicJwk.y, 'base64url');
const publicRaw = Buffer.concat([Buffer.from([0x04]), x, y]).toString('base64url');
const privateRaw = privateJwk.d;

console.log('מפתחות VAPID חדשים נוצרו.\n');
console.log('1) את המפתח הציבורי שמים ב-wrangler.toml תחת VAPID_PUBLIC_KEY:');
console.log(`\nVAPID_PUBLIC_KEY = "${publicRaw}"\n`);
console.log('2) את המפתח הפרטי שמים כסוד ב-Cloudflare (לא בקוד ולא בצ\'אט):');
console.log('\n   npx wrangler secret put VAPID_PRIVATE_KEY');
console.log('   וכשהפקודה מבקשת ערך, מדביקים את המפתח הפרטי הזה:\n');
console.log(privateRaw);
console.log('\n3) באותה הזדמנות מגדירים גם סוד חתימה ל-JWT (מחרוזת אקראית ארוכה):');
console.log('\n   npx wrangler secret put JWT_SECRET\n');
console.log('שימו לב: אם מייצרים מפתחות חדשים בעתיד, מנויי Push ישנים יפסיקו לעבוד');
console.log('והמשתמשים יצטרכו להפעיל התראות מחדש.');
