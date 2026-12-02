import { expect, it, vi } from 'vitest';

const { revokeCurrentAdminGrant } = vi.hoisted(() => ({ revokeCurrentAdminGrant: vi.fn() }));
vi.mock('@/lib/admin-access', () => ({
  ADMIN_COOKIE: 'gatherly_admin', adminCookieOptions: () => ({ path: '/', httpOnly: true }), revokeCurrentAdminGrant,
}));
vi.mock('@/lib/auth', () => ({
  SESSION_COOKIE: 'envelope_session', sessionCookieOptions: () => ({ path: '/', httpOnly: true }),
}));

import { POST } from '@/app/api/auth/signout/route';

it('clears both browser cookies even when server-side admin revocation cannot be confirmed', async () => {
  revokeCurrentAdminGrant.mockRejectedValueOnce(new Error('internal database detail'));
  const response = await POST();
  expect(response.status).toBe(503);
  const cookies = response.headers.getSetCookie();
  expect(cookies).toEqual(expect.arrayContaining([
    expect.stringMatching(/^envelope_session=;[^,]*Max-Age=0/i),
    expect.stringMatching(/^gatherly_admin=;[^,]*Max-Age=0/i),
  ]));
  const data = await response.json();
  expect(data).toMatchObject({ ok: false, signedOutLocally: true });
  expect(JSON.stringify(data)).not.toContain('internal database detail');
});
