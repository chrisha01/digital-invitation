import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type { PoolClient } from 'pg';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import { POST as confirmReset } from '@/app/api/auth/reset/confirm/route';
import { POST as requestReset } from '@/app/api/auth/reset/request/route';
import { createResetToken, createUser, issueSession, readSession, SESSION_COOKIE, verifyUser } from '@/lib/auth';
import { getPool } from '@/lib/db';

const database = new URL(process.env.DATABASE_URL ?? 'file:///unconfigured');
if (!['postgres:', 'postgresql:'].includes(database.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
    !/^\/[a-zA-Z0-9_-]+_test$/.test(database.pathname) || database.search) {
  throw new Error('Password-reset tests require a disposable loopback _test database.');
}

const accounts: string[] = [];
const originalPassword = 'fixture-original-password';

async function account() {
  const email = `${randomUUID()}@example.test`;
  const user = await createUser('Recovery Fixture', email, originalPassword);
  if (!user) throw new Error('Recovery fixture collision');
  accounts.push(user.id);
  return user;
}

async function tokenFor(email: string) {
  const token = await createResetToken(email);
  if (!token) throw new Error('Recovery fixture account missing');
  return token;
}

function confirmation(token: string, password: string) {
  return confirmReset(new Request('http://localhost/api/auth/reset/confirm', {
    method: 'POST', body: JSON.stringify({ token, password }),
  }));
}

async function waitForRowWaiters(blocker: PoolClient, expected: number) {
  for (let tries = 0; tries < 150; tries++) {
    await blocker.query('select pg_stat_clear_snapshot()');
    const { rows } = await blocker.query<{ count: number }>(
      `select count(*)::int from pg_stat_activity
        where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if (rows[0].count >= expected) return;
    await delay(20);
  }
  throw new Error('Expected reset confirmations did not reach the locked row.');
}

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await getPool().query('delete from users where id = any($1::text[])', [accounts.splice(0)]);
});

afterAll(async () => {
  await getPool().end();
});

it('commits one concurrent confirmation, retires the old session, and signs in only the winner', async () => {
  const user = await account();
  const oldSession = await issueSession(user.id, user.sessionVersion);
  expect(await readSession(oldSession)).toMatchObject({ id: user.id });
  const token = await tokenFor(user.email);
  const passwords = ['fixture-first-password', 'fixture-second-password'];
  const blocker = await getPool().connect();
  await blocker.query('begin');
  await blocker.query('select id from users where id = $1 for update', [user.id]);
  const pending = Promise.all(passwords.map((password) => confirmation(token, password)));
  try {
    await waitForRowWaiters(blocker, 2);
  } finally {
    await blocker.query('rollback');
    blocker.release();
  }
  const responses = await pending;
  expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);

  const winner = responses.findIndex(({ status }) => status === 200);
  const cookie = responses[winner].headers.get('set-cookie');
  expect(cookie).toContain(`${SESSION_COOKIE}=`);
  expect(responses[1 - winner].headers.get('set-cookie')).toBeNull();
  const session = cookie?.split(';', 1)[0].slice(SESSION_COOKIE.length + 1);
  expect(await readSession(session)).toMatchObject({ id: user.id });
  expect(await readSession(oldSession)).toBeNull();
  expect(await verifyUser(user.email, passwords[winner])).toMatchObject({ id: user.id });
  expect(await verifyUser(user.email, passwords[1 - winner])).toBeNull();
  expect(await verifyUser(user.email, originalPassword)).toBeNull();
  expect((await confirmation(token, originalPassword)).status).toBe(400);
});

it('does not consume a token that expires while confirmation waits for the row', async () => {
  const user = await account();
  const token = await tokenFor(user.email);
  await getPool().query('update users set reset_expires = $2 where id = $1', [user.id, Date.now() + 1800]);
  const blocker = await getPool().connect();
  await blocker.query('begin');
  await blocker.query('select id from users where id = $1 for update', [user.id]);
  const pending = confirmation(token, 'fixture-new-password');
  try {
    await waitForRowWaiters(blocker, 1);
    await blocker.query('select pg_sleep(2)');
  } finally {
    await blocker.query('rollback');
    blocker.release();
  }
  expect((await pending).status).toBe(400);
  expect(await verifyUser(user.email, originalPassword)).toMatchObject({ id: user.id });
});

function requestRecovery(email: string, next?: string) {
  vi.stubEnv('TRUST_PROXY', '1');
  return requestReset(new Request('http://untrusted.example.test/api/auth/reset/request', {
    method: 'POST', body: JSON.stringify({ email, next }),
    headers: { 'x-forwarded-for': `192.0.2.${++ip}`, 'x-forwarded-host': 'untrusted.example.test' },
  }));
}

let ip = 0;
function configureMail(provider: 'resend' | 'webhook') {
  vi.stubEnv('APP_URL', 'https://canonical.example.test:8443/ignored');
  vi.stubEnv('EMAIL_FROM', 'Recovery <test-sender@example.test>');
  vi.stubEnv('RESEND_API_KEY', provider === 'resend' ? 'provider-fixture-secret' : undefined);
  vi.stubEnv('EMAIL_API_URL', provider === 'webhook' ? 'https://gateway.example.test/send' : undefined);
  vi.stubEnv('EMAIL_API_KEY', provider === 'webhook' ? 'provider-fixture-secret' : undefined);
}

function linkIn(body: BodyInit | null | undefined) {
  const text = (JSON.parse(String(body)) as { text: string }).text;
  return new URL(text.split('\n').find((line) => line.startsWith('https://')) ?? '');
}

async function expectGeneric(response: Response) {
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
}

it.each(['resend', 'webhook'] as const)('uses the configured canonical HTTPS origin and retains the safe task with %s', async (provider) => {
  const user = await account();
  configureMail(provider);
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
  vi.stubGlobal('fetch', send);
  const next = '/app/i/fixture/guests?focus=add#task';
  await expectGeneric(await requestRecovery(user.email.toUpperCase(), next));
  await expectGeneric(await requestRecovery('unknown@example.test', next));
  expect(send).toHaveBeenCalledTimes(1);
  const body = send.mock.calls[0][1]?.body;
  const link = linkIn(body);
  expect(link.origin).toBe('https://canonical.example.test:8443');
  expect(link.pathname).toBe('/reset');
  expect(link.searchParams.get('next')).toBe(next);
  expect(send.mock.calls[0][1]?.redirect).toBe('error');
  const response = await confirmation(link.searchParams.get('token') ?? '', 'fixture-new-password');
  expect(response.status).toBe(200);
});

it.each(['missing_provider', 'invalid_origin'] as const)('returns a generic response without replacing a usable link on %s', async (reason) => {
  const user = await account();
  const token = await tokenFor(user.email);
  configureMail('resend');
  if (reason === 'missing_provider') vi.stubEnv('RESEND_API_KEY', undefined);
  else vi.stubEnv('APP_URL', 'http://canonical.example.test');
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
  vi.stubGlobal('fetch', send);
  await expectGeneric(await requestRecovery(user.email));
  await expectGeneric(await requestRecovery('unknown@example.test'));
  expect(send).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith('password_reset_request_failed', expect.objectContaining({ reason }));
  expect((await confirmation(token, 'fixture-new-password')).status).toBe(200);
});

it('clears a definitively rejected token without logging provider response bodies', async () => {
  const user = await account();
  configureMail('resend');
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  let token = '';
  const send = vi.fn<typeof fetch>().mockImplementation(async (_, options) => {
    token = linkIn(options?.body).searchParams.get('token') ?? '';
    const response = new Response(`${user.email} ${token} provider-fixture-secret`, { status: 422 });
    const readBody = vi.spyOn(response, 'text');
    // Failure handling must not await an untrusted provider response body.
    readBody.mockImplementation(() => { throw new Error('body must not be read'); });
    return response;
  });
  vi.stubGlobal('fetch', send);
  await expectGeneric(await requestRecovery(user.email));
  expect(token).not.toBe('');
  expect(log.mock.calls).toEqual([['password_reset_request_failed', { provider: 'resend', reason: 'rejected', status: 422 }]]);
  expect((await confirmation(token, 'fixture-new-password')).status).toBe(400);
});

it('does not remove a newer token when an older delivery fails', async () => {
  const user = await account();
  configureMail('webhook');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  let latest = '';
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(async () => {
    latest = await tokenFor(user.email);
    return new Response(null, { status: 403 });
  }));
  await expectGeneric(await requestRecovery(user.email, '//untrusted.example.test'));
  expect((await confirmation(latest, 'fixture-new-password')).status).toBe(200);
});

it('bounds an unresponsive provider and retains the link when delivery is uncertain', async () => {
  const user = await account();
  configureMail('webhook');
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const nativeTimeout = AbortSignal.timeout.bind(AbortSignal);
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => nativeTimeout(25));
  let token = '';
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(async (_, options) => {
    token = linkIn(options?.body).searchParams.get('token') ?? '';
    if (!options?.signal) throw new Error('Provider request has no deadline');
    const signal = options.signal;
    return new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  }));
  await expectGeneric(await requestRecovery(user.email));
  expect(timeout).toHaveBeenCalledWith(5000);
  expect(log.mock.calls).toEqual([['password_reset_request_failed', { provider: 'webhook', reason: 'timeout' }]]);
  expect((await confirmation(token, 'fixture-new-password')).status).toBe(200);
});

it('rejects non-string confirmation fields without consuming a valid link', async () => {
  const user = await account();
  const token = await tokenFor(user.email);
  for (const body of [{ token: 123, password: originalPassword }, { token, password: 123 }]) {
    const response = await confirmReset(new Request('http://localhost/api/auth/reset/confirm', {
      method: 'POST', body: JSON.stringify(body),
    }));
    expect(response.status).toBe(400);
  }
  expect((await confirmation(token, 'fixture-new-password')).status).toBe(200);
});
