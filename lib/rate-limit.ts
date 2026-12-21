import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { sessionSecret } from './auth';
import { sharedLimit, type RateLimitResult } from './shared-rate-limit';
export type { RateLimitResult } from './shared-rate-limit';


export const CLIENT_COOKIE = 'gatherly_client';
const CLIENT_MAX_AGE = 60 * 60 * 24 * 365;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


/**
 * A freshly issued id is on probation, because minting ids would otherwise be
 * the cheapest way round a short anonymous window. A guest replying, editing a
 * reply and sending a correction fits well inside this.
 */
const PROBATION_MS = 60 * 1000;
const PROBATION_REQUESTS = 5;

export function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  return sharedLimit(key, limit, windowMs, false);
}

function anonymousPool(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  return sharedLimit(key, limit, windowMs, true);
}

/** The 429 every limited route returns, with a Retry-After the browser honours. */
export function tooManyRequests(retryAfterSeconds: number) {
  return {
    error: 'Too many attempts. Please wait a moment and try again.',
    retryAfterSeconds,
  };
}

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.split('=');
    if (key.trim() === name) return rest.join('=').trim();
  }
  return null;
}

type KnownClient = { id: string; ageMs: number };

/** The id this browser was given, and only if the signature proves we issued it. */
async function verifiedClientId(request: Request): Promise<KnownClient | null> {
  const raw = cookieValue(request, CLIENT_COOKIE);
  if (!raw) return null;

  const [id, issuedAt, signature] = raw.split('.');
  if (!id || !issuedAt || !signature || !UUID.test(id)) return null;

  const issued = Number(issuedAt);
  if (!Number.isFinite(issued)) return null;

  const ageMs = Date.now() - issued;
  // A future timestamp is as impossible as a bad signature: treat it as forged.
  if (ageMs < 0 || ageMs > CLIENT_MAX_AGE * 1000) return null;

  const expected = Buffer.from(sign(`${id}.${issuedAt}`, await sessionSecret()));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { id, ageMs };
}

async function newClientCookie(): Promise<string> {
  const id = randomUUID();
  const issuedAt = String(Date.now());
  return `${id}.${issuedAt}.${sign(`${id}.${issuedAt}`, await sessionSecret())}`;
}

/**
 * How many proxies sit in front of the app. Each one appends the address it saw,
 * so the guest is that many entries in from the right: `TRUST_PROXY=1` for nginx,
 * `2` for a CDN edge in front of nginx, and so on. Unset means no proxy is known
 * and `X-Forwarded-For` cannot be trusted at all.
 */
function trustHops(): number {
  const raw = (process.env.TRUST_PROXY ?? '').trim().toLowerCase();
  if (!raw) return 0;
  if (raw === 'true' || raw === 'yes') return 1;
  const hops = Number(raw);
  return Number.isInteger(hops) && hops > 0 ? Math.min(hops, 10) : 0;
}

function isAddress(value: string | null | undefined): value is string {
  return Boolean(value && /^[0-9a-fA-F:.]{3,45}$/.test(value) && /[.:]/.test(value));
}

function addressFromProxy(request: Request, hops: number): string | null {
  const forwarded = (request.headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((hop) => hop.trim())
    .filter(Boolean);

  if (forwarded.length) {
    // Count in from the right. Anything further left was written by the client
    // and is there to be spoofed.
    const address = forwarded[Math.max(0, forwarded.length - hops)] ?? forwarded[0];
    if (isAddress(address)) return address;
  }

  const real = request.headers.get('x-real-ip')?.trim();
  return isAddress(real) ? real : null;
}

export type Gate =
  | { ok: true; applyCookie: (response: NextResponse) => NextResponse }
  | { ok: false; response: NextResponse };

/**
 * Counts this request against its caller's allowance.
 *
 * A caller is named by the address a trusted proxy reports, or failing that by
 * an id this server signed. A forged cookie fails the signature check and lands
 * in the shared pool, where the window is short — so the worst an attacker can
 * do is starve that pool for a minute, not for the route's whole window, and a
 * guest who keeps trying is served as soon as it refills.
 */
export async function rateGate(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
): Promise<Gate> {
  const hops = trustHops();
  const address = hops ? addressFromProxy(request, hops) : null;
  const known = address ? null : await verifiedClientId(request);

  let result: RateLimitResult;

  if (!address && !known) {
    result = await anonymousPool(`${scope}:pool`, limit, windowMs);
  } else {
    const key = `${scope}:${address ? `ip:${address}` : `client:${known?.id}`}`;
    // New ids prove themselves on a small allowance before getting the full one.
    const probation = !address && known ? known.ageMs < PROBATION_MS : false;
    const allowance = probation ? Math.min(limit, PROBATION_REQUESTS) : limit;
    result = await rateLimit(key, allowance, windowMs);
  }
  if (!result.ok) {
    return {
      ok: false,
      response: NextResponse.json(tooManyRequests(result.retryAfterSeconds), {
        status: 429,
        headers: { 'retry-after': String(result.retryAfterSeconds) },
      }),
    };
  }

  // Only a caller that got through earns an id, so a refused request cannot be
  // used as a machine for minting fresh allowances.
  const issued = !address && !known ? await newClientCookie() : null;

  return {
    ok: true,
    applyCookie: (response: NextResponse) => {
      if (issued) {
        response.cookies.set(CLIENT_COOKIE, issued, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: CLIENT_MAX_AGE,
          secure: process.env.NODE_ENV === 'production',
        });
      }
      return response;
    },
  };
}
