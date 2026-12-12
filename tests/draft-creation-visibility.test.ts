import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/invitations/route';
import { createDraftCredential } from '@/lib/draft-access';
import { readSession } from '@/lib/auth';
import type { Invitation } from '@/lib/types';

vi.mock('@/lib/auth', () => ({
  currentUserFromRequest: vi.fn(async () => null),
  readSession: vi.fn(async () => null),
  SESSION_COOKIE: 'envelope_session',
}));
vi.mock('@/lib/draft-access', () => ({
  createDraftCredential: vi.fn(async (_invitation: Invitation) => ({ secret: 'test-secret' })),
  setDraftCookie: vi.fn(),
}));
vi.mock('@/lib/rate-limit', () => ({
  rateGate: vi.fn(async () => ({ ok: true, applyCookie: <T>(response: T) => response })),
}));
vi.mock('@/lib/store', () => ({ putInvitationWithinCap: vi.fn(async () => true) }));
vi.mock('@/lib/my-invitations', () => ({ myInvitations: vi.fn(async () => []) }));

beforeEach(() => {
  vi.mocked(readSession).mockResolvedValue(null);
  vi.mocked(createDraftCredential).mockClear();
});

async function create(body: Record<string, unknown>) {
  return POST(new NextRequest('https://example.test/api/invitations', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }));
}

it.each(['public', 'private', 'link-only'] as const)(
  'persists %s visibility on a new anonymous draft', async (visibility) => {
    const response = await create({
      quickSetup: true,
      visibility,
      ...(visibility === 'public' ? { discoverabilityArea: 'Brooklyn' } : {}),
    });
    expect(response.status).toBe(201);
    const { invitation } = await response.json();
    expect(invitation.settings.visibility).toBe(visibility);
    if (visibility === 'public') expect(invitation.discoverability.area).toBe('Brooklyn');
    else expect(invitation.discoverability).toBeUndefined();
    expect(createDraftCredential).toHaveBeenCalledWith(expect.objectContaining({
      settings: expect.objectContaining({ visibility }),
    }));
  },
);

it('keeps private as the default and rejects unknown visibility values', async () => {
  const defaultResponse = await create({ quickSetup: true });
  expect(defaultResponse.status).toBe(201);
  expect((await defaultResponse.json()).invitation.settings.visibility).toBe('private');

  const invalidResponse = await create({ quickSetup: true, visibility: 'unlisted' });
  expect(invalidResponse.status).toBe(400);
});
