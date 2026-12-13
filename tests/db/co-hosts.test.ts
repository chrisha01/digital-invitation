import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';

const browser = vi.hoisted(() => ({ cookies: new Map<string, string>(), sendEmail: vi.fn() }));
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (key: string) => ({ value: browser.cookies.get(key) }) }),
}));
vi.mock('@/lib/email', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/email')>()),
  emailSetup: () => ({ provider: 'resend' }),
  sendEmail: browser.sendEmail,
}));

import { DELETE as revoke, POST as invite } from '@/app/api/invitations/[id]/collaborators/route';
import { POST as accept } from '@/app/api/invitations/[id]/collaborators/accept/route';
import { GET as list } from '@/app/api/invitations/route';
import { GET as view } from '@/app/api/invitations/[id]/route';
import { createUser, issueSession, SESSION_COOKIE, type SessionUser } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { buildInvitation } from '@/lib/defaults';
import { mutateInvitation, putInvitation } from '@/lib/store';

const database = new URL(process.env.DATABASE_URL ?? 'postgres://invalid/none');
if (database.hostname !== '127.0.0.1' || !database.pathname.endsWith('_test')) {
  throw new Error('Co-host tests require loopback Postgres and a disposable _test database.');
}

beforeEach(async () => {
  browser.cookies.clear();
  browser.sendEmail.mockReset().mockResolvedValue(undefined);
  vi.stubEnv('APP_URL', 'https://gatherly.example');
  await getPool().query('truncate invitations, users cascade');
});
afterEach(() => vi.unstubAllEnvs());
afterAll(() => getPool().end());

async function account(name: string) {
  const user = await createUser(name, `${name}@example.test`, 'test-only-password');
  if (!user) throw new Error('Could not create test account');
  return user;
}
async function signIn(user: SessionUser) {
  browser.cookies.set(SESSION_COOKIE, await issueSession(user.id, user.sessionVersion));
}
const route = (id: string) => `https://gatherly.example/api/invitations/${id}`;
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const invitationsRequest = () => new Request('https://gatherly.example/api/invitations', {
  headers: { cookie: `${SESSION_COOKIE}=${browser.cookies.get(SESSION_COOKIE)}` },
});

it('keeps a legacy email-only grant out of both listing and management', async () => {
  const owner = await account('owner');
  const helper = await account('helper');
  const invitation = { ...buildInvitation(), ownerId: owner.id };
  await putInvitation(invitation);
  await getPool().query(`update invitations set collaborators = array[$2::text],
    document = document || jsonb_build_object('collaborators', jsonb_build_array($2::text),
      'collaboratorAccountIds', jsonb_build_array($3::text)) where id = $1`,
  [invitation.id, helper.email, helper.id]);
  await signIn(helper);
  expect(await (await list(invitationsRequest())).json()).toEqual({ invitations: [] });
  expect((await view(new Request(route(invitation.id)), context(invitation.id))).status).toBe(404);
});

const inviteRequest = (id: string, email: string) => new Request(`${route(id)}/collaborators`, {
  method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://request.example' },
  body: JSON.stringify({ email }),
});

it('sends proof only to the invited mailbox and grants no access before acceptance', async () => {
  const owner = await account('owner');
  const helper = await account('helper');
  const { id } = await putInvitation({ ...buildInvitation(), ownerId: owner.id });
  await signIn(owner);
  const response = await invite(inviteRequest(id, helper.email), context(id));
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result.pendingCollaborators).toEqual([helper.email]);
  expect(browser.sendEmail).toHaveBeenCalledTimes(1);
  const message = browser.sendEmail.mock.calls[0][1];
  expect(message.to).toBe(helper.email);
  expect(message.text).toContain(`https://gatherly.example/co-host/${id}?token=`);
  expect(message.text).not.toContain('request.example');
  expect(JSON.stringify(result)).not.toContain('token=');
  await signIn(helper);
  expect(await (await list(invitationsRequest())).json()).toEqual({ invitations: [] });
  expect((await view(new Request(route(id)), context(id))).status).toBe(404);
});

const acceptRequest = (id: string, token: string | null) => new Request(`${route(id)}/collaborators/accept`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }),
});

async function issueInvite(id: string, owner: SessionUser, recipient: SessionUser) {
  await signIn(owner);
  expect((await invite(inviteRequest(id, recipient.email), context(id))).status).toBe(200);
  const text: string = browser.sendEmail.mock.lastCall?.[1].text;
  return new URL(text.split('\n').find((line) => line.startsWith('https://'))!).searchParams.get('token');
}

it('accepts once for the signed-in invited account and revokes its route and list access', async () => {
  const owner = await account('owner');
  const helper = await account('helper');
  const other = await account('other');
  const { id } = await putInvitation({ ...buildInvitation(), ownerId: owner.id });
  const token = await issueInvite(id, owner, helper);
  const request = () => accept(acceptRequest(id, token), context(id));

  browser.cookies.clear();
  expect((await request()).status).toBe(401);
  await signIn(other);
  expect((await request()).status).toBe(400);
  await signIn(helper);
  const responses = await Promise.all([request(), request()]);
  expect(responses.map(({ status }) => status).sort()).toEqual([200, 400]);
  await mutateInvitation(id, (stored) => { stored.title = 'Edited title'; });
  expect((await view(new Request(route(id)), context(id))).status).toBe(200);
  expect(await (await list(invitationsRequest())).json()).toMatchObject({ invitations: [{ id, role: 'co-host' }] });

  const removal = new Request(`${route(id)}/collaborators?${new URLSearchParams({ email: helper.email })}`, { method: 'DELETE' });
  expect((await revoke(removal, context(id))).status).toBe(403);
  await signIn(owner);
  expect((await revoke(removal, context(id))).status).toBe(200);
  await signIn(helper);
  expect((await request()).status).toBe(400);
  expect((await view(new Request(route(id)), context(id))).status).toBe(404);
  expect(await (await list(invitationsRequest())).json()).toEqual({ invitations: [] });
});

it('does not transfer an accepted grant when an address is used by a replacement account', async () => {
  const owner = await account('owner');
  const helper = await account('helper');
  const { id } = await putInvitation({ ...buildInvitation(), ownerId: owner.id });
  const token = await issueInvite(id, owner, helper);
  await signIn(helper);
  expect((await accept(acceptRequest(id, token), context(id))).status).toBe(200);
  await getPool().query('delete from users where id = $1', [helper.id]);
  const replacement = await account('helper');
  expect(replacement.id).not.toBe(helper.id);
  await signIn(replacement);
  expect((await view(new Request(route(id)), context(id))).status).toBe(404);
  expect(await (await list(invitationsRequest())).json()).toEqual({ invitations: [] });
});

it('invalidates a removed pending link even if the owner re-invites the same address', async () => {
  const owner = await account('owner');
  const helper = await account('helper');
  const { id } = await putInvitation({ ...buildInvitation(), ownerId: owner.id });
  const before = await issueInvite(id, owner, helper);
  const removal = new Request(`${route(id)}/collaborators?${new URLSearchParams({ email: helper.email })}`, { method: 'DELETE' });
  expect((await revoke(removal, context(id))).status).toBe(200);
  const after = await issueInvite(id, owner, helper);
  await signIn(helper);
  expect((await accept(acceptRequest(id, before), context(id))).status).toBe(400);
  expect((await accept(acceptRequest(id, after), context(id))).status).toBe(200);
});

it('does not record the acceptance credential when the mail provider returns an error', async () => {
  const owner = await account('owner');
  const helper = await account('helper');
  const { id } = await putInvitation({ ...buildInvitation(), ownerId: owner.id });
  browser.sendEmail.mockImplementationOnce(async (_setup, message: { text: string }) => {
    throw new Error(`Provider echoed ${message.text}`);
  });
  await signIn(owner);
  const response = await invite(inviteRequest(id, helper.email), context(id));
  const result = await response.json();
  expect(result.emails[0]).toMatchObject({ status: 'failed' });
  expect(result.pendingCollaborators).toEqual([helper.email]);
  expect(JSON.stringify(result)).not.toContain('token=');
  await signIn(helper);
  expect(await (await list(invitationsRequest())).json()).toEqual({ invitations: [] });
});
