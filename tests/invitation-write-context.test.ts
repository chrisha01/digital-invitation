import { NextRequest } from 'next/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/invitations/route';
import { DELETE } from '@/app/api/invitations/[id]/route';

const db = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn(), release: vi.fn() }));
const session = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ getPool: () => db }));
vi.mock('@/lib/auth', () => ({
  SESSION_COOKIE: 'envelope_session', readSession: session,
  currentUser: () => { throw new Error('cookies was called outside a request scope'); },
}));
vi.mock('@/lib/images', () => ({ imageUrls: () => [], discardImages: vi.fn() }));

function request(method: string, path: string, cookie = 'envelope_session=fixture') {
  return new NextRequest(`https://example.invalid${path}`, { method, headers: { cookie } });
}
const ctx = { params: Promise.resolve({ id: 'inv_fixture' }) };

beforeEach(() => {
  vi.resetAllMocks();
  session.mockImplementation(async (token) => token === 'fixture' ? { id: 'owner', plan: 'note' } : null);
  db.connect.mockResolvedValue(db);
  db.query.mockImplementation(async (sql: string) => ({ rows: sql.includes('count(') ? [{ total: 0 }]
    : sql.includes('select document') ? [{ document: { id: 'inv_fixture', ownerId: 'owner' }, co_host_grants: [] }] : [] }));
});

it('returns the committed draft even without a Next.js cache store', async () => {
  const response = await POST(request('POST', '/api/invitations'));
  expect(response.status).toBe(201);
  expect(db.query.mock.calls.map(([sql]) => sql.trim()).at(-1)).toBe('commit');
  expect((await response.json()).invitation.ownerId).toBe('owner');
});

it('deletes as the request owner without ambient cookies or a cache store', async () => {
  const response = await DELETE(request('DELETE', '/api/invitations/inv_fixture'), ctx);
  expect(response.status).toBe(200);
  expect(session).toHaveBeenCalledWith('fixture');
  expect(db.query).toHaveBeenCalledWith('delete from invitations where id = $1', ['inv_fixture']);
});

it('does not allow another account to delete the invitation', async () => {
  session.mockResolvedValueOnce({ id: 'other', plan: 'suite' });
  const response = await DELETE(request('DELETE', '/api/invitations/inv_fixture'), ctx);
  expect(response.status).toBe(403);
  expect(db.query.mock.calls.some(([sql]) => sql.startsWith('delete'))).toBe(false);
});
