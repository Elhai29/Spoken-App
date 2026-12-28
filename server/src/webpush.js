// Web Push אמיתי בלי תלויות: VAPID (ES256) + הצפנת aes128gcm
// לפי RFC 8291, עם WebCrypto בלבד.
//
// מפתחות VAPID בפורמט base64url גולמי:
// - ציבורי: נקודה לא דחוסה P-256 באורך 65 בתים (0x04 || x || y)
// - פרטי: סקלר באורך 32 בתים
// מייצרים אותם עם scripts/generate-vapid.mjs.

import { base64UrlEncode, base64UrlDecode } from './auth.js';

const encoder = new TextEncoder();

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  arrays.forEach((a) => { out.set(a, offset); offset += a.length; });
  return out;
}

async function hkdfExtract(salt, ikm) {
  const key = await crypto.subtle.importKey(
    'raw', salt, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, ikm));
}

async function hkdfExpand(prk, info, length) {
  const key = await crypto.subtle.importKey(
    'raw', prk, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const out = [];
  let previous = new Uint8Array(0);
  let counter = 1;
  let produced = 0;
  while (produced < length) {
    const block = new Uint8Array(await crypto.subtle.sign(
      'HMAC', key, concatBytes(previous, info, new Uint8Array([counter]))
    ));
    out.push(block);
    previous = block;
    produced += block.length;
    counter += 1;
  }
  return concatBytes(...out).slice(0, length);
}

async function importVapidPrivateKey(publicKeyBytes, privateKeyBytes) {
  const x = base64UrlEncode(publicKeyBytes.slice(1, 33));
  const y = base64UrlEncode(publicKeyBytes.slice(33, 65));
  const d = base64UrlEncode(privateKeyBytes);
  return crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x, y, d, ext: false },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
}

// JWT של VAPID לפי RFC 8292: aud = מקור שירות הפוש, exp עד 24 שעות.
export async function createVapidJwt(endpoint, subject, publicKey, privateKey) {
  const audience = new URL(endpoint).origin;
  const header = { typ: 'JWT', alg: 'ES256' };
  const payload = {
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: subject,
  };
  const unsigned = `${base64UrlEncode(encoder.encode(JSON.stringify(header)))}.${base64UrlEncode(encoder.encode(JSON.stringify(payload)))}`;
  const key = await importVapidPrivateKey(
    base64UrlDecode(publicKey), base64UrlDecode(privateKey)
  );
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned)
  );
  return `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;
}

// הצפנת מטען לפי RFC 8291 (aes128gcm).
export async function encryptPushPayload(subscription, payloadText) {
  const uaPublic = base64UrlDecode(subscription.keys.p256dh);
  const authSecret = base64UrlDecode(subscription.keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) {
    throw new Error('מפתח p256dh של המנוי אינו תקין');
  }

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']
  );
  const asPublic = new Uint8Array(
    await crypto.subtle.exportKey('raw', ephemeral.publicKey)
  );
  const uaKey = await crypto.subtle.importKey(
    'raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []
  );
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey }, ephemeral.privateKey, 256
  ));

  const keyInfo = concatBytes(
    encoder.encode('WebPush: info\0'), uaPublic, asPublic
  );
  const prkKey = await hkdfExtract(authSecret, ecdhSecret);
  const ikm = await hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hkdfExtract(salt, ikm);
  const cek = await hkdfExpand(prk, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdfExpand(prk, encoder.encode('Content-Encoding: nonce\0'), 12);

  // רשומה יחידה: מטען + בייט מפריד 0x02 (אחרון).
  const plaintext = concatBytes(encoder.encode(payloadText), new Uint8Array([0x02]));
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, tagLength: 128 }, aesKey, plaintext
  ));

  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);
  return concatBytes(salt, recordSize, new Uint8Array([asPublic.length]), asPublic, ciphertext);
}

// שליחת פוש למנוי אחד. מחזיר {status, gone} — gone=true כשצריך
// למחוק את המנוי (404/410 מהדפדפן).
export async function sendWebPush(subscription, payload, vapid, fetchFn = fetch) {
  const body = await encryptPushPayload(subscription, JSON.stringify(payload));
  const jwt = await createVapidJwt(
    subscription.endpoint, vapid.subject, vapid.publicKey, vapid.privateKey
  );
  const response = await fetchFn(subscription.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: '86400',
      Urgency: 'high',
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
    },
    body,
  });
  return { status: response.status, gone: response.status === 404 || response.status === 410 };
}
