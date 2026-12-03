import { createHmac, createPublicKey, createVerify, randomBytes, timingSafeEqual } from 'node:crypto';
import { sessionSecret } from './auth';

/**
 * Google sign-in over plain OAuth 2.0 endpoints: no SDK, no stored profile, and
 * no dependency that has to be rebuilt for the standalone deploy. The button is
 * hidden and the routes refuse until both client values are set.
 */

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const STATE_TTL_MS = 10 * 60 * 1000;
const JWKS_TTL_MS = 60 * 60 * 1000;
const NETWORK_TIMEOUT_MS = 5_000;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export const GOOGLE_STATE_COOKIE = 'gatherly_google';

export type GoogleSetup = { clientId: string; clientSecret: string };
export type GoogleProfile = { sub: string; email: string; name: string };

type Jwk = { kid?: string; kty?: string; n?: string; e?: string };
export type GoogleJwks = { keys: Jwk[] };

export function googleSetup(): GoogleSetup | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** The one callback URL registered for this deployment, never a request header. */
export function googleRedirectUri(origin: URL): string {
  return new URL('/api/auth/google/callback', origin.origin).href;
}

export function googleAuthorizeUrl(setup: GoogleSetup, redirectUri: string, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', setup.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  // Someone with a work and a personal Google account needs to pick one.
  url.searchParams.set('prompt', 'select_account');
  return url.href;
}

/**
 * The state is compared against the cookie and the destination rides along in the
 * cookie, both signed, so a callback without a start made by this server fails
 * and nothing can be redirected to a foreign host.
 */
export async function sealGoogleState(
  next: string,
): Promise<{ state: string; cookie: string }> {
  const state = randomBytes(24).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({ state, next, exp: Date.now() + STATE_TTL_MS }),
  ).toString('base64url');
  const signature = createHmac('sha256', await sessionSecret()).update(payload).digest('base64url');
  return { state, cookie: `${payload}.${signature}` };
}

export async function openGoogleState(
  value: string | undefined,
): Promise<{ state: string; next: string } | null> {
  if (!value) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra !== undefined) return null;

  const expected = createHmac('sha256', await sessionSecret()).update(payload).digest('base64url');
  if (!sameValue(signature, expected)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      state?: unknown;
      next?: unknown;
      exp?: unknown;
    };
    if (typeof data.state !== 'string' || typeof data.next !== 'string') return null;
    if (typeof data.exp !== 'number' || Date.now() >= data.exp) return null;
    return { state: data.state, next: data.next };
  } catch {
    return null;
  }
}

/** Both states are server-issued; compare them without leaking a prefix. */
export function sameGoogleState(given: string | null, expected: string): boolean {
  return given !== null && sameValue(given, expected);
}

/** Exchanges the one-time code and returns the ID token, or null on any failure. */
export async function exchangeGoogleCode(
  setup: GoogleSetup,
  redirectUri: string,
  code: string,
): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: setup.clientId,
        client_secret: setup.clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(NETWORK_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;

  const data = (await res.json().catch(() => null)) as { id_token?: unknown } | null;
  return typeof data?.id_token === 'string' ? data.id_token : null;
}

let cachedJwks: { at: number; keys: Jwk[] } | null = null;

export async function fetchGoogleJwks(): Promise<GoogleJwks> {
  if (cachedJwks && Date.now() - cachedJwks.at < JWKS_TTL_MS) return { keys: cachedJwks.keys };

  const res = await fetch(CERTS_URL, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(NETWORK_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error('Google certificates request failed.');

  const data = (await res.json()) as { keys?: unknown };
  const keys = Array.isArray(data.keys)
    ? data.keys.filter(
        (key): key is Jwk =>
          Boolean(key) &&
          typeof key === 'object' &&
          typeof (key as Jwk).n === 'string' &&
          typeof (key as Jwk).e === 'string',
      )
    : [];
  if (!keys.length) throw new Error('Google certificates response was empty.');
  cachedJwks = { at: Date.now(), keys };
  return { keys };
}

/**
 * Checks the ID token's RS256 signature against Google's published keys, then
 * the issuer, audience, expiry and that Google confirmed the address. Anything
 * unexpected is a refusal, not a partial profile.
 */
export function verifyGoogleIdToken(
  idToken: string,
  { clientId, jwks, now = Date.now() }: { clientId: string; jwks: GoogleJwks; now?: number },
): GoogleProfile | null {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  let header: { alg?: unknown; kid?: unknown };
  let claims: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

  const key = jwks.keys.find((entry) => entry.kid === header.kid && entry.kty === 'RSA');
  if (!key?.n || !key.e) return null;

  let signed = false;
  try {
    const publicKey = createPublicKey({ key: { kty: 'RSA', n: key.n, e: key.e }, format: 'jwk' });
    signed = createVerify('RSA-SHA256')
      .update(`${parts[0]}.${parts[1]}`)
      .verify(publicKey, Buffer.from(parts[2], 'base64url'));
  } catch {
    return null;
  }
  if (!signed) return null;

  const { iss, aud, exp, iat, email, sub, name } = claims;
  if (typeof iss !== 'string' || !ISSUERS.includes(iss)) return null;
  if (aud !== clientId) return null;
  if (typeof exp !== 'number' || exp * 1000 <= now) return null;
  if (typeof iat === 'number' && iat * 1000 > now + CLOCK_SKEW_MS) return null;
  // Google only returns this token for an address it has verified.
  if (claims.email_verified !== true && claims.email_verified !== 'true') return null;
  if (typeof email !== 'string' || typeof sub !== 'string' || !sub) return null;

  const address = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return null;
  const display = typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : address.split('@')[0];
  return { sub, email: address, name: display };
}

function sameValue(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
