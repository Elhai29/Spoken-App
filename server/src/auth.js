// אימות SPOKEN: PBKDF2-SHA256 לסיסמאות ו-JWT HS256 למפגשים.
// WebCrypto בלבד, בלי תלויות חיצוניות. עובד ב-Worker וב-Node.

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function base64UrlEncode(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  arr.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecode(text) {
  const padded = String(text).replace(/-/g, '+').replace(/_/g, '/')
    + '='.repeat((4 - (String(text).length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

const PBKDF2_ITERATIONS = 100000;

async function pbkdf2(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256
  );
  return new Uint8Array(bits);
}

// פורמט: pbkdf2$<iterations>$<salt>$<hash> (base64url)
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return ['pbkdf2', PBKDF2_ITERATIONS, base64UrlEncode(salt), base64UrlEncode(hash)].join('$');
}

export async function verifyPassword(password, stored) {
  try {
    const [scheme, iterationsText, saltText, hashText] = String(stored || '').split('$');
    if (scheme !== 'pbkdf2') return false;
    const iterations = Number(iterationsText);
    if (!Number.isInteger(iterations) || iterations < 1) return false;
    const expected = base64UrlDecode(hashText);
    const actual = await pbkdf2(password, base64UrlDecode(saltText), iterations);
    return timingSafeEqual(actual, expected);
  } catch (e) {
    return false;
  }
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']
  );
}

export async function signJwt(payload, secret, expiresInSeconds = 30 * 24 * 60 * 60) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const body = { ...payload, iat: now, exp: now + expiresInSeconds };
  const unsigned = `${base64UrlEncode(encoder.encode(JSON.stringify(header)))}.${base64UrlEncode(encoder.encode(JSON.stringify(body)))}`;
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(unsigned));
  return `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export async function verifyJwt(token, secret) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const [headerText, bodyText, signatureText] = parts;
    const header = JSON.parse(decoder.decode(base64UrlDecode(headerText)));
    if (header.alg !== 'HS256') return null;
    const valid = await crypto.subtle.verify(
      'HMAC', await hmacKey(secret),
      base64UrlDecode(signatureText), encoder.encode(`${headerText}.${bodyText}`)
    );
    if (!valid) return null;
    const payload = JSON.parse(decoder.decode(base64UrlDecode(bodyText)));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch (e) {
    return null;
  }
}
