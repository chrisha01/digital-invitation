import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPool } from './db';
import { DEFAULT_AUTH_DESTINATION, authPageHref, safeAuthDestination } from './auth-destination';
import { planKey, type PlanKey } from './plan-caps';

export const SESSION_COOKIE = 'envelope_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
const RESET_MINUTES = 30;
/** A signup link is not read straight away, so it lives longer than a reset. */
const VERIFY_MINUTES = 60 * 24;

type UserRow = {
  id: string;
  name: string;
  email: string;
  salt: string;
  hash: string;
  password_enabled: boolean;
  created_at: Date;
  password_changed_at: Date;
  reset_hash: string | null;
  reset_expires: string | null;
  email_verified_at: Date | null;
  google_sub: string | null;
  verify_hash: string | null;
  verify_expires: string | null;
  plan: string;
};

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  sessionVersion: string;
  plan: PlanKey;
};

const iso = (value: Date | string) => new Date(value).toISOString();

function toPublic(row: UserRow): SessionUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.email_verified_at !== null,
    createdAt: iso(row.created_at),
    // No plan, or one this build does not know, is the smallest plan.
    plan: planKey(row.plan),
    // Accounts made before sessions were versioned were signed with their
    // creation time, so that is what the import stores here too.
    sessionVersion: iso(row.password_changed_at),
  };
}

const digest = (password: string, salt: string) => scryptSync(password, salt, 64).toString('hex');
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export function validateSignup(input: {
  name?: string;
  email?: string;
  password?: string;
}): { error: string } | { name: string; email: string; password: string } {
  const name = (input.name ?? '').trim().slice(0, 60);
  const email = (input.email ?? '').trim().toLowerCase().slice(0, 200);
  const password = input.password ?? '';

  if (!name) return { error: 'Tell us your name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'That email does not look right.' };
  if (password.length < 8) return { error: 'Use at least 8 characters for the password.' };
  if (password.length > 200) return { error: 'That password is too long.' };

  return { name, email, password };
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters for the password.';
  if (password.length > 200) return 'That password is too long.';
  return null;
}

/** Creates the account, or returns null when the email is already taken. */
export async function createUser(
  name: string,
  email: string,
  password: string,
  { verified = false } = {},
): Promise<SessionUser | null> {
  const id = `user_${randomBytes(8).toString('hex')}`;
  const salt = randomBytes(16).toString('hex');
  const now = new Date();

  // The unique email index is what settles a race between two signups.
  const result = await getPool().query(
    `insert into users (id, name, email, salt, hash, created_at, password_changed_at, email_verified_at)
     values ($1, $2, $3, $4, $5, $6, $6, $7)
     on conflict (email) do nothing`,
    [id, name, email.trim().toLowerCase(), salt, digest(password, salt), now, verified ? now : null],
  );
  if (!result.rowCount) return null;

  return {
    id,
    name,
    email: email.trim().toLowerCase(),
    emailVerified: verified,
    createdAt: now.toISOString(),
    sessionVersion: now.toISOString(),
    // The column's default, spelled out so a create cannot forget it.
    plan: 'note',
  };
}

export async function verifyUser(email: string, password: string): Promise<SessionUser | null> {
  const { rows } = await getPool().query<UserRow>('select * from users where email = $1', [
    email.trim().toLowerCase(),
  ]);
  const user = rows[0];
  if (!user || !user.password_enabled) return null;

  const attempt = Buffer.from(digest(password, user.salt), 'hex');
  const expected = Buffer.from(user.hash, 'hex');
  if (attempt.length !== expected.length || !timingSafeEqual(attempt, expected)) return null;
  return toPublic(user);
}

export async function getUserById(id: string): Promise<SessionUser | null> {
  const { rows } = await getPool().query<UserRow>('select * from users where id = $1', [id]);
  return rows[0] ? toPublic(rows[0]) : null;
}

/** True while this account is the only one, used to adopt pre-account invitations. */
export async function isOnlyUser(userId: string): Promise<boolean> {
  const { rows } = await getPool().query<{ total: number; first: string | null }>(
    'select count(*)::int as total, min(id) as first from users',
  );
  return rows[0].total === 1 && rows[0].first === userId;
}

/**
 * A single-use link, valid for half an hour. Returns null when no account has
 * that email, so the route can answer without saying which.
 */
export async function createResetToken(email: string): Promise<string | null> {
  const token = randomBytes(24).toString('base64url');
  const result = await getPool().query(
    `update users set reset_hash = $2,
       reset_expires = floor(extract(epoch from clock_timestamp()) * 1000)::bigint + $3
     where email = $1`,
    [email.trim().toLowerCase(), tokenHash(token), RESET_MINUTES * 60 * 1000],
  );
  return result.rowCount ? token : null;
}

/** Remove only the link this delivery attempted, never a link issued since. */
export async function revokeResetToken(email: string, token: string): Promise<void> {
  await getPool().query(
    'update users set reset_hash = null, reset_expires = null where email = $1 and reset_hash = $2',
    [email.trim().toLowerCase(), tokenHash(token)],
  );
}

export async function resetPassword(token: string, password: string): Promise<SessionUser | null> {
  const pool = getPool();
  const hash = tokenHash(token);
  // An inexpensive lookup skips scrypt for invalid links. The write below, not
  // this lookup, is authoritative for both token identity and expiration.
  const candidate = await pool.query(
    `select 1 from users where reset_hash = $1
      and reset_expires > extract(epoch from clock_timestamp()) * 1000`,
    [hash],
  );
  if (!candidate.rowCount) return null;

  const salt = randomBytes(16).toString('hex');
  const { rows } = await pool.query<UserRow>(
    `with locked as materialized (
       select id, reset_expires from users where reset_hash = $1 for update
     )
     update users as u
        set salt = $2, hash = $3, password_enabled = true,
            email_verified_at = coalesce(u.email_verified_at, clock_timestamp()),
            password_changed_at = greatest(
              clock_timestamp(), date_trunc('milliseconds', u.password_changed_at) + interval '1 millisecond'
            ),
            reset_hash = null, reset_expires = null
       from locked
      where u.id = locked.id and u.reset_hash = $1
        and locked.reset_expires > extract(epoch from clock_timestamp()) * 1000
      returning u.*`,
    [hash, salt, digest(password, salt)],
  );
  // The CTE's row lock ensures the volatile expiry check happens after any wait.
  const user = rows[0];
  if (!user) return null;
  forgetUser(user.id);
  return toPublic(user);
}

/**
 * A single-use confirmation link, valid for a day. Returns null once the address
 * is already confirmed, so a resend never repoints an old message.
 */
export async function createVerifyToken(email: string): Promise<{ token: string; name: string } | null> {
  const token = randomBytes(24).toString('base64url');
  const result = await getPool().query<{ name: string }>(
    `update users set verify_hash = $2,
       verify_expires = floor(extract(epoch from clock_timestamp()) * 1000)::bigint + $3
     where email = $1 and email_verified_at is null
     returning name`,
    [email.trim().toLowerCase(), tokenHash(token), VERIFY_MINUTES * 60 * 1000],
  );
  return result.rows[0] ? { token, name: result.rows[0].name } : null;
}

/** Remove only the link this delivery attempted, never a link issued since. */
export async function revokeVerifyToken(email: string, token: string): Promise<void> {
  await getPool().query(
    'update users set verify_hash = null, verify_expires = null where email = $1 and verify_hash = $2',
    [email.trim().toLowerCase(), tokenHash(token)],
  );
}

export async function confirmEmail(token: string, password: string): Promise<SessionUser | null> {
  const salt = randomBytes(16).toString('hex');
  const { rows } = await getPool().query<UserRow>(
    `update users set email_verified_at = clock_timestamp(), salt = $2, hash = $3,
       password_enabled = true,
       password_changed_at = greatest(clock_timestamp(), date_trunc('milliseconds', password_changed_at) + interval '1 millisecond'),
       verify_hash = null, verify_expires = null, reset_hash = null, reset_expires = null
     where verify_hash = $1
       and email_verified_at is null
       and verify_expires > extract(epoch from clock_timestamp()) * 1000
     returning *`,
    [tokenHash(token), salt, digest(password, salt)],
  );
  const user = rows[0];
  if (!user) return null;
  forgetUser(user.id);
  return toPublic(user);
}

/**
 * Signs in from a Google ID token that `verifyGoogleIdToken` already checked.
 * Google verified the address, so the account it creates or links is confirmed.
 */
export async function signInWithApple(profile: {
  sub: string; email?: string; name?: string;
}): Promise<{ user: SessionUser; created: boolean } | null> {
  const pool = getPool();
  if (!profile.sub) return null;
  const linked = await pool.query<UserRow>('select * from users where apple_sub = $1', [profile.sub]);
  if (linked.rows[0]) return { user: toPublic(linked.rows[0]), created: false };

  const email = profile.email?.trim().toLowerCase() ?? '';
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  // Only link an existing account whose email was already verified.
  const existing = await pool.query<UserRow>(
    `update users set apple_sub = $2 where email = $1 and apple_sub is null
     and email_verified_at is not null returning *`, [email, profile.sub],
  );
  if (existing.rows[0]) {
    forgetUser(existing.rows[0].id);
    return { user: toPublic(existing.rows[0]), created: false };
  }
  const id = `user_${randomBytes(8).toString('hex')}`;
  const salt = randomBytes(16).toString('hex');
  const now = new Date();
  const name = profile.name?.trim().slice(0, 60) || email.split('@')[0].slice(0, 60);
  const inserted = await pool.query<UserRow>(
    `insert into users (id, name, email, salt, hash, created_at, password_changed_at,
     email_verified_at, apple_sub, password_enabled)
     values ($1, $2, $3, $4, $5, $6, $6, $6, $7, false)
     on conflict do nothing returning *`,
    [id, name, email, salt, digest(randomBytes(32).toString('hex'), salt), now, profile.sub],
  );
  if (inserted.rows[0]) return { user: toPublic(inserted.rows[0]), created: true };
  const raced = await pool.query<UserRow>('select * from users where apple_sub = $1', [profile.sub]);
  return raced.rows[0] ? { user: toPublic(raced.rows[0]), created: false } : null;
}

export async function signInWithGoogle(profile: {
  sub: string;
  email: string;
  name: string;
}, onCreated?: () => void): Promise<SessionUser | null> {
  const pool = getPool();
  const email = profile.email.trim().toLowerCase();
  const name = profile.name.trim().slice(0, 60) || email.split('@')[0];
  if (!profile.sub || !email || !name) return null;

  // The account this Google identity already links to.
  const linked = await pool.query<UserRow>('select * from users where google_sub = $1', [profile.sub]);
  if (linked.rows[0]) return toPublic(linked.rows[0]);

  // An unverified password account may have been created by someone else.
  // Never attach a provider identity while preserving that person's password.
  const existing = await pool.query<UserRow>(
    `update users set google_sub = $2
     where email = $1 and google_sub is null and email_verified_at is not null
     returning *`,
    [email, profile.sub],
  );
  if (existing.rows[0]) {
    forgetUser(existing.rows[0].id);
    return toPublic(existing.rows[0]);
  }

  // The address belongs to a different Google identity: refuse rather than take
  // the account over.
  const taken = await pool.query('select 1 from users where email = $1', [email]);
  if (taken.rowCount) return null;

  const id = `user_${randomBytes(8).toString('hex')}`;
  const salt = randomBytes(16).toString('hex');
  const now = new Date();
  const inserted = await pool.query<UserRow>(
    `insert into users (id, name, email, salt, hash, created_at, password_changed_at, email_verified_at, google_sub, password_enabled)
     values ($1, $2, $3, $4, $5, $6, $6, $6, $7, false)
     on conflict (email) do nothing
     returning *`,
    [id, name, email, salt, digest(randomBytes(32).toString('hex'), salt), now, profile.sub],
  );
  if (inserted.rows[0]) {
    onCreated?.();
    return toPublic(inserted.rows[0]);
  }
  return null;
}

// Kept on globalThis so `next dev` reloading this module does not throw the
// cached key away and re-query the database on the next request.
const globalForAuth = globalThis as typeof globalThis & {
  __gatherlySecret?: Promise<string> | null;
  __gatherlyUsers?: Map<string, { user: SessionUser | null; at: number }>;
};

/**
 * The signing key for session cookies, kept in the database so every instance
 * signs and verifies the same cookies and a restart cannot log everybody out.
 */
export function sessionSecret(): Promise<string> {
  const cachedSecret = globalForAuth.__gatherlySecret;
  if (cachedSecret) return cachedSecret;

  const pending = (async () => {
    const pool = getPool();
    const existing = await pool.query<{ value: string }>(
      "select value from app_settings where key = 'session_secret'",
    );
    if (existing.rows[0]?.value) return existing.rows[0].value;

    const value = randomBytes(32).toString('hex');
    // Another instance may create it first; whoever loses reads the winner.
    await pool.query(
      "insert into app_settings (key, value) values ('session_secret', $1) on conflict (key) do nothing",
      [value],
    );
    const stored = await pool.query<{ value: string }>(
      "select value from app_settings where key = 'session_secret'",
    );
    return stored.rows[0].value;
  })();

  // Never cache a failure: a database blip must not poison the secret for good.
  globalForAuth.__gatherlySecret = pending;
  pending.catch(() => {
    globalForAuth.__gatherlySecret = null;
  });
  return pending;
}

/**
 * Every request needs the signed-in user's row, and a remote database charges a
 * full round trip for each query, so one lookup is reused briefly. A deleted
 * account or a changed password therefore takes at most this long to bite; a
 * reset clears the entry straight away.
 */
const USER_TTL_MS = 15_000;

/**
 * Drops the cached row so the next read sees a change made elsewhere, such as a
 * payment recorded by the webhook or by the return from Checkout.
 */
export function forgetUser(id: string) {
  globalForAuth.__gatherlyUsers?.delete(id);
}

async function userForSession(id: string): Promise<SessionUser | null> {
  const cache = (globalForAuth.__gatherlyUsers ??= new Map());
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < USER_TTL_MS) return hit.user;

  const user = await getUserById(id);
  cache.set(id, { user, at: Date.now() });
  return user;
}

async function sign(payload: string): Promise<string> {
  const key = await sessionSecret();
  return createHmac('sha256', key).update(payload).digest('base64url');
}

function sameSignature(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function issueSession(userId: string, version: string): Promise<string> {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, sv: version, exp: Date.now() + SESSION_MAX_AGE * 1000, jti: randomBytes(16).toString('base64url') }),
  ).toString('base64url');
  return `${payload}.${await sign(payload)}`;
}

/** Mobile tokens have a separate signing context and cannot be used as web cookies. */
export async function issueMobileSession(userId: string, version: string): Promise<string> {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, sv: version, exp: Date.now() + 24 * 60 * 60 * 1000, jti: randomBytes(16).toString('base64url') }),
  ).toString('base64url');
  return `${payload}.${await sign(`mobile:${payload}`)}`;
}

export async function readSession(token: string | undefined, { fresh = false, mobile = false } = {}): Promise<SessionUser | null> {
  if (!token || token.length > 4096) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined || !/^[\w-]+$/.test(payload) || signature.length !== 43) return null;
  try {
    // Session signing depends on the database-backed shared secret. If the
    // database is temporarily unavailable, treat the cookie as unverifiable
    // for this request instead of letting public pages fail with a 500.
    if (!sameSignature(signature, await sign(mobile ? `mobile:${payload}` : payload))) return null;

    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      sv?: string;
      exp?: number;
    };
    if (typeof data.uid !== 'string' || !data.uid || typeof data.sv !== 'string' ||
      typeof data.exp !== 'number' || !Number.isSafeInteger(data.exp) || Date.now() >= data.exp) return null;
    // Admin authorization always bypasses the ordinary user cache.
    const user = await (fresh ? getUserById(data.uid) : userForSession(data.uid));
    // A reset changes the password version, which retires every older session.
    if (!user || user.sessionVersion !== data.sv) return null;
    return user;
  } catch {
    if (mobile) throw new Error('Mobile session verification is temporarily unavailable.');
    return null;
  }
}

/** Native API routes accept only explicitly scoped bearer tokens. */
export async function mobileUserFromRequest(request: Request): Promise<SessionUser | null> {
  const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(request.headers.get('authorization') ?? '');
  return readSession(match?.[1], { mobile: true, fresh: true });
}

export async function currentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  return readSession(jar.get(SESSION_COOKIE)?.value);
}

/** Route handlers can read their request cookie header without Next's async API. */
export async function currentUserFromRequest(request: Request): Promise<SessionUser | null> {
  const prefix = `${SESSION_COOKIE}=`;
  const token = request.headers
    .get('cookie')
    ?.split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);
  return readSession(token);
}

/**
 * Server pages: anyone signed out is sent to the sign-in page. An optional
 * `next` keeps them on the task they asked for instead of the dashboard.
 */
export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) {
    redirect(authPageHref('/signin', safeAuthDestination(next, { allowCoHost: true }) ?? DEFAULT_AUTH_DESTINATION));
  }
  return user;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  };
}
