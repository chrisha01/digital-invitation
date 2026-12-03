import { NextRequest } from 'next/server';
import { expect, it, vi } from 'vitest';
import { POST } from '@/app/api/invitations/route';
import { readSession } from '@/lib/auth';
import { putInvitationWithinCap } from '@/lib/store';

vi.mock('@/lib/auth', () => ({
  currentUser: () => { throw new Error('cookies was called outside a request scope'); },
  readSession: vi.fn(), SESSION_COOKIE: 'envelope_session',
}));
vi.mock('@/lib/store', () => ({ putInvitationWithinCap: vi.fn(async () => true) }));
vi.mock('@/lib/my-invitations', () => ({ cachedMyInvitations: vi.fn() }));

it('creates a draft for the verified request session without ambient cookies', async () => {
  vi.mocked(readSession).mockResolvedValue({ id: 'owner', name: 'Owner', email: 'owner@example.invalid',
    createdAt: '', emailVerified: true, sessionVersion: '1', plan: 'note' });
  const response = await POST(new NextRequest('https://example.invalid/api/invitations', {
    method: 'POST', headers: { cookie: 'envelope_session=fixture' }, body: JSON.stringify({ ownerId: 'other' }),
  }));
  expect(response.status).toBe(201);
  expect(readSession).toHaveBeenCalledWith('fixture');
  expect(putInvitationWithinCap).toHaveBeenCalledWith(expect.objectContaining({ ownerId: 'owner' }), 1);
});
