import { afterEach, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn(), release: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'private-session-fixture' }) }) }));
vi.mock('@/lib/auth', () => ({
  SESSION_COOKIE: 'envelope_session',
  readSession: async () => ({ id: 'operator', sessionVersion: '2026-01-01T00:00:00.000Z' }),
}));
vi.mock('@/lib/admin-totp', () => ({ parseAdminTotpSecrets: () => new Map([['operator', Buffer.alloc(20)]]), isAdminTotpCode: () => true }));
vi.mock('@/lib/auth-origin', () => ({ authEmailOrigin: () => 'https://example.test' }));
vi.mock('@/lib/db', () => ({ getPool: () => db }));

import { POST } from '@/app/api/admin/unlock/route';

function submit() {
  return POST(new Request('https://example.test/api/admin/unlock', {
    method: 'POST', headers: { host: 'example.test', origin: 'https://example.test', 'content-type': 'application/json' },
    body: JSON.stringify({ code: '123456' }),
  }));
}

afterEach(() => { vi.resetAllMocks(); vi.restoreAllMocks(); });

it('logs only the verification stage and SQLSTATE while keeping the browser 503 empty', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  db.connect.mockResolvedValue(db);
  db.query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rowCount: 1 })
    .mockRejectedValueOnce(Object.assign(new Error('private database details and code 123456'), { code: '42501' }))
    .mockResolvedValueOnce({});
  const result = await submit();
  expect(result.status).toBe(503);
  expect(await result.text()).toBe('');
  expect(result.headers.get('cache-control')).toBe('no-store');
  expect(log.mock.calls).toEqual([['admin unlock failed', { stage: 'state-init', sqlState: '42501' }]]);
  expect(db.query).toHaveBeenLastCalledWith('rollback');
  expect(db.release).toHaveBeenCalledOnce();
});

it('does not echo arbitrary error codes or raw connection errors', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  db.connect.mockRejectedValueOnce(Object.assign(new Error('private connection detail'), { code: '42501\n' }));
  expect((await submit()).status).toBe(503);
  expect(log.mock.calls).toEqual([['admin unlock failed', { stage: 'db-connect', sqlState: null }]]);
});
