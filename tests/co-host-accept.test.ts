import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/invitations/[id]/collaborators/accept/route';
import { authPageHref, safeAuthDestination } from '@/lib/auth-destination';
import { coHostAcceptLink } from '@/lib/co-host-token';

const mocks = vi.hoisted(() => ({ currentUser: vi.fn(), acceptCoHostGrant: vi.fn() }));
vi.mock('@/lib/auth', () => ({ currentUser: mocks.currentUser, sessionSecret: async () => 'local-test-signing-key' }));
vi.mock('@/lib/co-host-grants', () => ({ acceptCoHostGrant: mocks.acceptCoHostGrant }));

const user = { id: 'user_invited', email: 'cohost@example.com' };
const nonce = 'd7482439-c6f0-4517-bb74-ba42c32c9c7d';
const origin = 'https://gatherly.example';
const link = (id = 'inv_1', now = Date.now()) => coHostAcceptLink(origin, id, nonce, now);
const token = async (id?: string, now?: number) => new URL(await link(id, now)).searchParams.get('token');
const post = async (value: string | null) => POST(new Request(`${origin}/api/invitations/inv_1/collaborators/accept`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }),
}), { params: Promise.resolve({ id: 'inv_1' }) });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentUser.mockResolvedValue(user);
  mocks.acceptCoHostGrant.mockResolvedValue(true);
});

it('accepts explicitly for the authenticated account using its emailed link', async () => {
  const response = await post(await token());
  expect(response.status).toBe(200);
  expect(mocks.acceptCoHostGrant).toHaveBeenCalledWith('inv_1', user, nonce, expect.any(Number));
});

it('requires sign-in before accepting', async () => {
  mocks.currentUser.mockResolvedValue(null);
  expect((await post(await token())).status).toBe(401);
  expect(mocks.acceptCoHostGrant).not.toHaveBeenCalled();
});

it('does not accept a link intended for another invitation', async () => {
  expect((await post(await token('inv_2'))).status).toBe(400);
  expect(mocks.acceptCoHostGrant).not.toHaveBeenCalled();
});

it('does not accept an expired link', async () => {
  expect((await post(await token('inv_1', 0))).status).toBe(400);
  expect(mocks.acceptCoHostGrant).not.toHaveBeenCalled();
});

it('does not grant access if the account or pending grant no longer matches', async () => {
  mocks.acceptCoHostGrant.mockResolvedValue(false);
  expect((await post(await token())).status).toBe(400);
});

it('requires the explicit JSON acceptance request', async () => {
  const response = await POST(new Request(`${origin}/api/invitations/inv_1/collaborators/accept`, {
    method: 'POST', body: JSON.stringify({ token: await token() }),
  }), { params: Promise.resolve({ id: 'inv_1' }) });
  expect(response.status).toBe(415);
  expect(mocks.acceptCoHostGrant).not.toHaveBeenCalled();
});

it('preserves the scoped emailed link as a sign-in continuation', async () => {
  const url = new URL(await link());
  const next = `${url.pathname}${url.search}`;
  expect(safeAuthDestination(next, { allowCoHost: true })).toBe(next);
  expect(safeAuthDestination(next)).toBeUndefined();
  expect(authPageHref('/reset', next)).toBe('/reset');
  expect(safeAuthDestination(`${next}&next=https://other.example`, { allowCoHost: true })).toBeUndefined();
  expect(safeAuthDestination(`${url.origin}${next}`)).toBeUndefined();
});
