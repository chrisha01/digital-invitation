import { expect, it, vi } from 'vitest';
import { PUT } from '@/app/api/invitations/[id]/route';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { getInvitation, mutateInvitation } from '@/lib/store';

vi.mock('@/lib/access', () => ({ canManage: vi.fn(() => true), isOwner: vi.fn(() => true) }));
vi.mock('@/lib/auth', () => ({ currentUserFromRequest: vi.fn(async () => ({ id: 'owner' })), readSession: vi.fn(), SESSION_COOKIE: 'envelope_session' }));
vi.mock('@/lib/store', () => ({
  deleteInvitation: vi.fn(), getInvitation: vi.fn(), mutateInvitation: vi.fn(),
}));
vi.mock('@/lib/images', () => ({ discardImages: vi.fn(), imageUrls: vi.fn((invitation) => [
  invitation?.card?.photo,
  invitation?.card?.portrait,
  invitation?.backdrop?.image,
].filter((url): url is string => typeof url === 'string' && url.length > 0)) }));

const legacyUrl = 'https://images.example.invalid/gatherly/invitations/owner/photo.jpg';
const invitation = {
  id: 'inv_private_test',
  title: 'Dinner',
  card: { layers: [], photo: legacyUrl, portrait: null },
  event: { startsAt: '', endsAt: '' },
  settings: { visibility: 'public' },
  page: {},
};

it('does not mark an invitation private while it still references a legacy public image', async () => {
  const previous = {
    S3_BUCKET: process.env.S3_BUCKET,
    S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    S3_PUBLIC_BASE_URL: process.env.S3_PUBLIC_BASE_URL,
  };
  process.env.S3_BUCKET = 'gatherly-test';
  process.env.S3_ACCESS_KEY_ID = 'test-access-key';
  process.env.S3_SECRET_ACCESS_KEY = 'test-secret-key';
  process.env.S3_PUBLIC_BASE_URL = 'https://images.example.invalid/gatherly';
  vi.mocked(currentUserFromRequest).mockResolvedValue({ id: 'owner' } as never);
  vi.mocked(canManage).mockReturnValue(true);
  vi.mocked(getInvitation).mockResolvedValue(invitation as never);
  vi.mocked(mutateInvitation).mockResolvedValue(invitation as never);

  const request = new Request('https://example.invalid/api/invitations/inv_private_test', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...invitation, settings: { visibility: 'private' } }),
  });
  const response = await PUT(request, { params: Promise.resolve({ id: invitation.id }) });

  try {
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining('Replace or remove images') });
    expect(mutateInvitation).not.toHaveBeenCalled();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
