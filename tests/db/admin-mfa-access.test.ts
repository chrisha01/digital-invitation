import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import { adminAccess, ADMIN_COOKIE } from '@/lib/admin-access';
import { createUser, issueSession, SESSION_COOKIE, type SessionUser } from '@/lib/auth';
import { totpAtStep } from '@/lib/admin-totp';
import { getPool } from '@/lib/db';
import { POST as unlock } from '@/app/api/admin/unlock/route';
import { POST as signout } from '@/app/api/auth/signout/route';

const jar = vi.hoisted(() => new Map<string, { value: string }>());
vi.mock('next/headers', () => ({ cookies: async () => jar }));
vi.mock('server-only', () => ({}));

const database = new URL(process.env.DATABASE_URL ?? 'file:///unconfigured');
if (!['postgres:', 'postgresql:'].includes(database.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
    !/^\/[a-zA-Z0-9_-]+_test$/.test(database.pathname) || database.search) {
  throw new Error('Admin MFA tests require a disposable loopback _test database.');
}

const FIXTURE_BASE32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // Public RFC 6238 sample, never deploy.
const FIXTURE_SECRET = Buffer.from('12345678901234567890');
const ORIGIN = 'https://operator.example.test';
const users: string[] = [];

async function createFixture() {
  const user = await createUser('Admin MFA fixture', `${randomUUID()}@example.test`, 'fixture-only-password');
  if (!user) throw new Error('Admin fixture account collision');
  users.push(user.id);
  return user;
}

function setCookie(name: string, value: string) { jar.set(name, { value }); }

async function signIn(user: SessionUser) {
  const session = await issueSession(user.id, user.sessionVersion);
  setCookie(SESSION_COOKIE, session);
  return session;
}

async function eligible() {
  const user = await createFixture();
  vi.stubEnv('ADMIN_TOTP_SECRETS', JSON.stringify({ [user.id]: FIXTURE_BASE32 }));
  vi.stubEnv('APP_URL', ORIGIN);
  return user;
}

function post(body: unknown, origin: string | null = ORIGIN, url = `${ORIGIN}/api/admin/unlock`, host?: string) {
  return unlock(new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), host: host ?? new URL(url).host },
    body: JSON.stringify(body),
  }));
}

async function codes() {
  const { rows: [{ step }] } = await getPool().query<{ step: number }>(
    'select floor(extract(epoch from clock_timestamp()) / 30)::integer as step',
  );
  const valid = [-1, 0, 1, 2].map((offset) => totpAtStep(FIXTURE_SECRET, step + offset));
  const invalid = Array.from({ length: 5 }, (_, i) => String(i).repeat(6)).find((code) => !valid.includes(code));
  if (!invalid) throw new Error('Unexpected fixture collision');
  return { valid: valid[1], invalid };
}

function receiveGrant(response: Response) {
  const header = response.headers.get('set-cookie') ?? '';
  const match = new RegExp(`${ADMIN_COOKIE}=([^;]+);`).exec(header);
  expect(match).not.toBeNull();
  setCookie(ADMIN_COOKIE, match![1]);
  return header;
}

afterEach(async () => {
  jar.clear();
  vi.unstubAllEnvs();
  await getPool().query('delete from users where id = any($1::text[])', [users.splice(0)]);
});
afterAll(async () => { await getPool().end(); });

it('requires explicit eligibility by account ID and an ordinary signed session', async () => {
  vi.stubEnv('ADMIN_TOTP_SECRETS', '');
  expect(await adminAccess()).toEqual({ status: 'disabled' });
  const user = await eligible();
  expect(await adminAccess()).toEqual({ status: 'signed-out' });
  expect((await post({ code: '000000' })).status).toBe(401);
  setCookie(SESSION_COOKIE, 'unsigned');
  expect(await adminAccess()).toEqual({ status: 'signed-out' });
  await signIn(await createFixture());
  expect(await adminAccess()).toEqual({ status: 'forbidden' });
  expect((await post({ code: '000000' })).status).toBe(403);
  await signIn(user);
  expect(await adminAccess()).toEqual({ status: 'mfa-required' });
});

it('unlocks only via canonical POST and gives no grant for malformed input', async () => {
  await signIn(await eligible());
  const { valid } = await codes();
  expect((await post({ code: valid }, 'https://different.example.test')).status).toBe(403);
  expect((await post({ code: valid }, null)).status).toBe(403);
  expect((await post({ code: valid }, 'https://other.example.test', 'https://other.example.test/api/admin/unlock')).status).toBe(403);
  for (const body of [null, { code: 123456 }, { code: '123456\n' }, { code: '123456', extra: true }, { code: 'a'.repeat(200) }]) {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(response.headers.has('set-cookie')).toBe(false);
  }
  vi.stubEnv('NODE_ENV', 'production');
  // Next can reconstruct Request.url with its internal listener address behind a proxy.
  expect((await post({ code: valid }, ORIGIN, `${ORIGIN}/api/admin/unlock`, 'different.example.test')).status).toBe(403);
  const response = await post({ code: valid }, ORIGIN, 'https://127.0.0.1:3210/api/admin/unlock', 'operator.example.test');
  expect(response.status).toBe(303);
  expect(response.headers.get('location')).toBe(`${ORIGIN}/admin`);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.text()).toBe('');
  const cookie = receiveGrant(response);
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Strict/i);
  expect(cookie).toMatch(/; Secure/i);
  expect(cookie).toMatch(/Max-Age=900/i);
  expect(await adminAccess()).toMatchObject({ status: 'authorized' });
});

it('does not transfer an unlock to a new ordinary session, and immediately respects password resets', async () => {
  const user = await eligible();
  const session = await signIn(user);
  receiveGrant(await post({ code: (await codes()).valid }));
  expect(await adminAccess()).toMatchObject({ status: 'authorized', user: { id: user.id } });
  await signIn(user);
  expect(await adminAccess()).toEqual({ status: 'mfa-required' });
  setCookie(SESSION_COOKIE, session);
  await getPool().query("update users set password_changed_at = password_changed_at + interval '1 second' where id = $1", [user.id]);
  expect(await adminAccess()).toEqual({ status: 'signed-out' });
});

it('atomically consumes one code across concurrent requests and signs out the server-side grant', async () => {
  await signIn(await eligible());
  const { valid } = await codes();
  const responses = await Promise.all(Array.from({ length: 2 }, () => post({ code: valid })));
  expect(responses.map((r) => r.status).sort()).toEqual([303, 401]);
  receiveGrant(responses.find((r) => r.status === 303)!);
  expect(await adminAccess()).toMatchObject({ status: 'authorized' });
  const ended = await signout();
  expect(ended.status).toBe(200);
  expect(ended.headers.get('set-cookie')).toContain(`${ADMIN_COOKIE}=;`);
  expect(ended.headers.get('set-cookie')).toContain(`${SESSION_COOKIE}=;`);
  // Keep sending both old, copied cookie values after signout.
  expect(await adminAccess()).toEqual({ status: 'mfa-required' });
  expect((await post({ code: valid })).status).toBe(401);
});

it('limits concurrent attempts per operator even across ordinary sessions', async () => {
  const user = await eligible();
  await signIn(user);
  const { valid, invalid } = await codes();
  const first = await Promise.all(Array.from({ length: 8 }, () => post({ code: invalid })));
  expect(first.map((response) => response.status).sort()).toEqual([401, 401, 401, 401, 401, 429, 429, 429]);
  await signIn(user);
  const locked = await post({ code: valid });
  expect(locked.status).toBe(429);
  expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(0);
  await getPool().query("update admin_access_state set attempt_window_at = clock_timestamp() - interval '6 minutes' where user_id = $1", [user.id]);
  expect((await post({ code: valid })).status).toBe(303);
});

it('expires the real grant and stops accepting one issued under a rotated or removed secret', async () => {
  const user = await eligible();
  await signIn(user);
  receiveGrant(await post({ code: (await codes()).valid }));
  const config = process.env.ADMIN_TOTP_SECRETS;
  vi.stubEnv('ADMIN_TOTP_SECRETS', JSON.stringify({ [user.id]: `A${FIXTURE_BASE32.slice(1)}` }));
  expect(await adminAccess()).toEqual({ status: 'mfa-required' });
  vi.stubEnv('ADMIN_TOTP_SECRETS', config);
  expect(await adminAccess()).toMatchObject({ status: 'authorized' });
  await getPool().query('update admin_access_state set grant_expires_at = clock_timestamp() where user_id = $1', [user.id]);
  expect(await adminAccess()).toEqual({ status: 'mfa-required' });
  vi.stubEnv('ADMIN_TOTP_SECRETS', '');
  expect(await adminAccess()).toEqual({ status: 'disabled' });
});
