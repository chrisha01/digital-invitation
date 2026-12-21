import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, randomBytes, sign, timingSafeEqual, verify } from 'node:crypto';
import { sessionSecret } from './auth';
import { getPool } from './db';

const audience = 'com.withgatherly.mobile';
const lifetime = 5 * 60_000;
type AppleKey = { kid: string; kty: string; n: string; e: string; alg?: string; use?: string };
let keys: { expires: number; values: AppleKey[] } | undefined;

function clientSecret() {
  const team = process.env.APPLE_TEAM_ID?.trim();
  const kid = process.env.APPLE_KEY_ID?.trim();
  const pem = process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
  if (!team || !kid || !pem) throw new Error('Apple sign-in is not configured');
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const data = encode({ alg: 'ES256', kid }) + '.' +
    encode({ iss: team, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: audience });
  const sig = sign('sha256', Buffer.from(data), { key: createPrivateKey(pem), dsaEncoding: 'ieee-p1363' });
  return data + '.' + sig.toString('base64url');
}

export async function exchangeAppleCode(code: unknown) {
  if (typeof code !== 'string' || !code || code.length > 2048) return null;
  const response = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ client_id: audience, client_secret: clientSecret(), grant_type: 'authorization_code', code }),
  });
  if (!response.ok) return null;
  const data = await response.json() as { id_token?: string; refresh_token?: string };
  return data.id_token && data.refresh_token ? { identity: data.id_token, refresh: data.refresh_token } : null;
}

async function tokenKey() {
  return createHash('sha256').update('apple-refresh-encryption:' + await sessionSecret()).digest();
}

export async function encryptAppleToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await tokenKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString('base64url')).join('.');
}

export async function revokeAppleToken(value: string) {
  const [iv, tag, ciphertext] = value.split('.').map(part => Buffer.from(part, 'base64url'));
  if (!iv || !tag || !ciphertext) throw new Error('Invalid Apple token');
  const decipher = createDecipheriv('aes-256-gcm', await tokenKey(), iv);
  decipher.setAuthTag(tag);
  const token = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  const response = await fetch('https://appleid.apple.com/auth/revoke', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ client_id: audience, client_secret: clientSecret(), token, token_type_hint: 'refresh_token' }),
  });
  if (!response.ok) throw new Error('Apple authorization could not be revoked');
}

async function signature(payload: string) {
  return createHmac('sha256', await sessionSecret()).update('apple-mobile-challenge:' + payload).digest('base64url');
}

export async function appleChallenge() {
  const nonce = randomBytes(32).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ nonce, exp: Date.now() + lifetime })).toString('base64url');
  return { nonce, challenge: payload + '.' + await signature(payload) };
}

async function readChallenge(value: unknown): Promise<string | null> {
  if (typeof value !== 'string' || value.length > 500) return null;
  const [payload, sig, extra] = value.split('.');
  if (!payload || !sig || extra !== undefined) return null;
  const expected = Buffer.from(await signature(payload));
  const received = Buffer.from(sig);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { nonce?: unknown; exp?: unknown };
    return typeof data.nonce === 'string' && typeof data.exp === 'number' && data.exp > Date.now() ? data.nonce : null;
  } catch { return null; }
}

async function appleKeys(): Promise<AppleKey[]> {
  if (keys && keys.expires > Date.now()) return keys.values;
  const response = await fetch('https://appleid.apple.com/auth/keys', { signal: AbortSignal.timeout(10000), cache: 'no-store' });
  if (!response.ok) throw new Error('Apple keys unavailable');
  const data = await response.json() as { keys?: AppleKey[] };
  if (!Array.isArray(data.keys)) throw new Error('Invalid Apple keys');
  keys = { values: data.keys, expires: Date.now() + 60 * 60_000 };
  return keys.values;
}

export async function verifyAppleIdentity(token: unknown, challenge: unknown) {
  const nonce = await readChallenge(challenge);
  if (!nonce || typeof token !== 'string' || token.length > 12000) return null;
  const [header, body, sig, extra] = token.split('.');
  if (!header || !body || !sig || extra !== undefined) return null;
  try {
    const meta = JSON.parse(Buffer.from(header, 'base64url').toString()) as { alg?: string; kid?: string };
    if (meta.alg !== 'RS256' || !meta.kid) return null;
    const key = (await appleKeys()).find(item => item.kid === meta.kid && item.kty === 'RSA' &&
      (!item.alg || item.alg === 'RS256') && (!item.use || item.use === 'sig'));
    if (!key) return null;
    const publicKey = createPublicKey({ key: { kty: key.kty, n: key.n, e: key.e }, format: 'jwk' });
    if (!verify('RSA-SHA256', Buffer.from(header + '.' + body), publicKey, Buffer.from(sig, 'base64url'))) return null;
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString()) as {
      iss?: string; aud?: string; sub?: string; exp?: number; iat?: number; nonce?: string;
      email?: string; email_verified?: boolean | string;
    };
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== 'https://appleid.apple.com' || claims.aud !== audience ||
        !claims.sub || typeof claims.sub !== 'string' || claims.sub.length > 255 ||
        typeof claims.exp !== 'number' || claims.exp <= now || typeof claims.iat !== 'number' ||
        claims.iat > now + 60 || claims.iat < now - 600 || claims.nonce !== nonce) return null;
    const hash = createHash('sha256').update(nonce).digest('hex');
    await getPool().query('delete from apple_sign_in_nonces where expires_at < now()');
    const used = await getPool().query(
      "insert into apple_sign_in_nonces (nonce_hash, expires_at) values ($1, now() + interval '5 minutes') on conflict do nothing returning nonce_hash", [hash],
    );
    if (!used.rowCount) return null;
    return { sub: claims.sub, email: claims.email_verified === true || claims.email_verified === 'true' ? claims.email : undefined };
  } catch { return null; }
}
