import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { sessionSecret, type SessionUser } from './auth';

const TTL = 5 * 60_000;
export const challengeFor = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');
export const validChallenge = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export function mobileGoogleReturn(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 300) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol === 'gatherly:' && url.hostname === 'oauth' && url.pathname === '/google' && !url.port) return url.href;
    if (process.env.NODE_ENV !== 'production' && ['exp:', 'exps:'].includes(url.protocol) && url.pathname.endsWith('/--/oauth/google')) return url.href;
  } catch {}
  return null;
}

export function mobileGoogleTarget(next: string): { challenge: string; returnUrl: string } | null {
  try {
    const url = new URL(next, 'https://gatherly.invalid');
    if (url.origin !== 'https://gatherly.invalid' || url.pathname !== '/api/mobile/google/complete') return null;
    const challenge = url.searchParams.get('challenge');
    const rawReturn = url.searchParams.get('return');
    const returnUrl = rawReturn === 'handoff' ? 'handoff' : mobileGoogleReturn(rawReturn);
    return validChallenge(challenge) && returnUrl ? { challenge, returnUrl } : null;
  } catch { return null; }
}

export function newMobileGoogleVerifier() { return randomBytes(32).toString('base64url'); }

export async function issueMobileGoogleCode(user: SessionUser, challenge: string, created = false) {
  const payload = Buffer.from(JSON.stringify({ id: user.id, version: user.sessionVersion, challenge, created, exp: Date.now() + TTL })).toString('base64url');
  const signature = createHmac('sha256', await sessionSecret()).update('mobile-google:' + payload).digest('base64url');
  return payload + '.' + signature;
}

export async function openMobileGoogleCode(code: unknown, verifier: unknown): Promise<{ id: string; version: string; created: boolean } | null> {
  if (typeof code !== 'string' || code.length > 1200 || !validChallenge(verifier)) return null;
  const [payload, signature, extra] = code.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  const expected = createHmac('sha256', await sessionSecret()).update('mobile-google:' + payload).digest('base64url');
  const a = Buffer.from(signature); const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { id?: unknown; version?: unknown; challenge?: unknown; exp?: unknown; created?: unknown };
    if (typeof data.id !== 'string' || typeof data.version !== 'string' || typeof data.exp !== 'number' || data.exp <= Date.now() || data.challenge !== challengeFor(verifier)) return null;
    return { id: data.id, version: data.version, created: data.created === true };
  } catch { return null; }
}
