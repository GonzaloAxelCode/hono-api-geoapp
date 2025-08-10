// src/utils/jwt.js
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const base64url = (input) => {
  let bytes;
  if (typeof input === 'string') bytes = encoder.encode(input);
  else if (input instanceof Uint8Array) bytes = input;
  else bytes = new Uint8Array(input);
  const str = btoa(String.fromCharCode(...bytes));
  return str.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const str = atob(s);
  return Uint8Array.from(str, (c) => c.charCodeAt(0));
};

async function importHmacKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signJWT(payload = {}, secret, opts = {}) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const iat = Math.floor(Date.now() / 1000);
  const body = { ...payload, iat };
  if (opts.expiresIn) body.exp = iat + opts.expiresIn;
  if (opts.notBefore) body.nbf = iat + opts.notBefore;
  const h = base64url(JSON.stringify(header));
  const p = base64url(JSON.stringify(body));
  const toSign = `${h}.${p}`;
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(toSign));
  return `${toSign}.${base64url(new Uint8Array(signature))}`;
}

export async function verifyJWT(token, secret) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return { ok: false, reason: 'invalid_format' };
    const [h, p, s] = parts;
    const toSign = `${h}.${p}`;
    const key = await importHmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(s), encoder.encode(toSign));
    if (!ok) return { ok: false, reason: 'invalid_signature' };
    const payload = JSON.parse(decoder.decode(fromBase64Url(p)));
    const now = Math.floor(Date.now() / 1000);
    if (payload.nbf && now < payload.nbf) return { ok: false, reason: 'not_yet_valid' };
    if (payload.exp && now >= payload.exp) return { ok: false, reason: 'expired' };
    return { ok: true, payload };
  } catch (e) {
    return { ok: false, reason: 'exception', error: e.message };
  }
}

export async function generateRefreshToken() {
  const arr = crypto.getRandomValues(new Uint8Array(48));
  return base64url(arr);
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}
