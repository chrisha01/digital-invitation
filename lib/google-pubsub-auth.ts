import { createPublicKey, verify, type JsonWebKey } from 'node:crypto';

type Key = JsonWebKey & { kid?: string; alg?: string; use?: string };
let keys: { values: Key[]; expires: number } | null = null;
async function googleKeys(refresh = false) {
  if (!refresh && keys && keys.expires > Date.now()) return keys.values;
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs', {
    redirect: 'error', signal: AbortSignal.timeout(10_000), cache: 'no-store',
  });
  if (!response.ok) throw new Error('Google key service unavailable');
  const body = await response.json() as { keys?: Key[] };
  if (!Array.isArray(body.keys)) throw new Error('Google key service unavailable');
  keys = { values: body.keys, expires: Date.now() + 5 * 60_000 };
  return keys.values;
}

/** Validate the Google-signed OIDC token issued to our Pub/Sub push identity. */
export async function authorizedPlayPush(header: string | null): Promise<boolean> {
  const audience = process.env.GOOGLE_PLAY_PUBSUB_AUDIENCE?.trim();
  const email = process.env.GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT?.trim();
  if (!audience || !email || !header?.startsWith('Bearer ') || header.length > 8192) return false;
  const parts = header.slice(7).split('.');
  if (parts.length !== 3 || parts.some(p => !/^[A-Za-z0-9_-]+$/.test(p))) return false;
  let jwt: { alg?: string; kid?: string }, claims: { iss?: string; aud?: string; exp?: number; iat?: number; email?: string; email_verified?: boolean };
  try {
    jwt = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  } catch { return false; }
  if (!jwt || !claims || jwt.alg !== 'RS256' || typeof jwt.kid !== 'string' || jwt.kid.length > 128) return false;
  const now = Math.floor(Date.now() / 1000);
  if ((claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') || claims.aud !== audience ||
      claims.email !== email || claims.email_verified !== true || typeof claims.exp !== 'number' || claims.exp <= now ||
      typeof claims.iat !== 'number' || claims.iat > now + 60) return false;
  const key = (await googleKeys()).find(k => k.kid === jwt.kid && k.kty === 'RSA' && (!k.alg || k.alg === 'RS256') && (!k.use || k.use === 'sig'));
  if (!key) return false;
  try {
    return verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  } catch { return false; }
}
