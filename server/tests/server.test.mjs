// בדיקות שרת SPOKEN: סיסמאות, JWT, VAPID והצפנת Web Push.
// הרצה מתיקיית server: npm test
import test from 'node:test';
import assert from 'node:assert/strict';

import { hashPassword, verifyPassword, signJwt, verifyJwt, base64UrlDecode } from '../src/auth.js';
import { createVapidJwt, encryptPushPayload, sendWebPush } from '../src/webpush.js';

async function generateVapidKeys() {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']
  );
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const b64 = (bytes) => Buffer.from(bytes).toString('base64url');
  return {
    publicKey: b64(publicRaw),
    privateKey: privateJwk.d,
    verifyKey: pair.publicKey,
  };
}

async function generateSubscription() {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']
  );
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    pair,
    auth,
    subscription: {
      endpoint: 'https://push.example.com/sub/123',
      keys: {
        p256dh: Buffer.from(publicRaw).toString('base64url'),
        auth: Buffer.from(auth).toString('base64url'),
      },
    },
  };
}

test('PBKDF2: סיסמה נכונה עוברת, שגויה נדחית', async () => {
  const stored = await hashPassword('סיסמה-חזקה-123');
  assert.match(stored, /^pbkdf2\$100000\$/);
  assert.equal(await verifyPassword('סיסמה-חזקה-123', stored), true);
  assert.equal(await verifyPassword('סיסמה אחרת', stored), false);
  assert.equal(await verifyPassword('סיסמה-חזקה-123', 'garbage'), false);
});

test('JWT HS256: חתימה, אימות ודחיית שיבוש', async () => {
  const token = await signJwt({ sub: 'אלחי', role: 'owner' }, 'test-secret');
  const payload = await verifyJwt(token, 'test-secret');
  assert.equal(payload.sub, 'אלחי');
  assert.equal(payload.role, 'owner');
  assert.ok(payload.exp > payload.iat);
  assert.equal(await verifyJwt(token, 'wrong-secret'), null);
  const tampered = `${token.slice(0, -2)}aa`;
  assert.equal(await verifyJwt(tampered, 'test-secret'), null);
});

test('VAPID JWT: מבנה ES256 וחתימה תקינה', async () => {
  const keys = await generateVapidKeys();
  const jwt = await createVapidJwt(
    'https://push.example.com/sub/123', 'mailto:test@example.com',
    keys.publicKey, keys.privateKey
  );
  const [headerText, payloadText, signatureText] = jwt.split('.');
  const header = JSON.parse(Buffer.from(headerText, 'base64url').toString());
  const payload = JSON.parse(Buffer.from(payloadText, 'base64url').toString());
  assert.equal(header.alg, 'ES256');
  assert.equal(payload.aud, 'https://push.example.com');
  assert.equal(payload.sub, 'mailto:test@example.com');
  assert.ok(payload.exp > Math.floor(Date.now() / 1000));

  const valid = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' }, keys.verifyKey,
    base64UrlDecode(signatureText),
    new TextEncoder().encode(`${headerText}.${payloadText}`)
  );
  assert.equal(valid, true);
});

test('הצפנת Web Push: מבנה aes128gcm ופענוח מלא בצד המקבל', async () => {
  const { pair, auth, subscription } = await generateSubscription();
  const payload = JSON.stringify({ title: 'מועד חדש', body: 'האם אתה בעניין להגיע?' });
  const body = await encryptPushPayload(subscription, payload);

  // מבנה: salt(16) + record size(4) + id length(1) + מפתח שולח(65) + מוצפן
  const recordSize = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0);
  assert.equal(recordSize, 4096);
  assert.equal(body[20], 65);
  assert.equal(body[21], 0x04);
  const plaintextLength = new TextEncoder().encode(payload).length;
  assert.equal(body.length, 21 + 65 + plaintextLength + 1 + 16);

  // פענוח כמו דפדפן: ECDH + HKDF לפי RFC 8291.
  const salt = body.slice(0, 16);
  const asPublic = body.slice(21, 86);
  const ciphertext = body.slice(86);
  const uaPublic = base64UrlDecode(subscription.keys.p256dh);
  const asKey = await crypto.subtle.importKey(
    'raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []
  );
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: asKey }, pair.privateKey, 256
  ));
  const enc = new TextEncoder();
  const concat = (...arrays) => {
    const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
    let offset = 0;
    arrays.forEach((a) => { out.set(a, offset); offset += a.length; });
    return out;
  };
  const hmac = async (keyBytes, data) => new Uint8Array(await crypto.subtle.sign(
    'HMAC',
    await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
    data
  ));
  const expand = async (prk, info, length) => {
    const block = await hmac(prk, concat(info, new Uint8Array([1])));
    return block.slice(0, length);
  };
  const prkKey = await hmac(auth, ecdhSecret);
  const ikm = await expand(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const prk = await hmac(salt, ikm);
  const cek = await expand(prk, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await expand(prk, enc.encode('Content-Encoding: nonce\0'), 12);
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const decrypted = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, ciphertext
  ));
  assert.equal(decrypted[decrypted.length - 1], 0x02);
  assert.equal(new TextDecoder().decode(decrypted.slice(0, -1)), payload);
});

test('sendWebPush: כותרות VAPID וזיהוי מנוי מת (410)', async () => {
  const keys = await generateVapidKeys();
  const { subscription } = await generateSubscription();
  let captured = null;
  const fakeFetch = async (url, options) => {
    captured = { url, options };
    return { status: 410 };
  };
  const result = await sendWebPush(
    subscription,
    { title: 'מועד חדש', body: 'האם אתה בעניין להגיע?' },
    { publicKey: keys.publicKey, privateKey: keys.privateKey, subject: 'mailto:test@example.com' },
    fakeFetch
  );
  assert.equal(result.status, 410);
  assert.equal(result.gone, true);
  assert.equal(captured.url, subscription.endpoint);
  assert.equal(captured.options.headers['Content-Encoding'], 'aes128gcm');
  assert.match(captured.options.headers.Authorization, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
});
