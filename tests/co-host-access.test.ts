import { describe, expect, it } from 'vitest';
import { canManage } from '@/lib/access';
import type { SessionUser } from '@/lib/auth';
import { buildInvitation } from '@/lib/defaults';

const user: SessionUser = {
  id: 'user_invited', name: 'Co-host', email: 'cohost@example.com',
  createdAt: '', emailVerified: true, sessionVersion: '', plan: 'note',
};

const invitation = {
  ...buildInvitation(), ownerId: 'user_owner', collaborators: [user.email],
};

describe('co-host authorization', () => {
  it('does not grant management access from an email-only record', () => {
    expect(canManage(invitation, user)).toBe(false);
  });

  it('checks the accepted account, not another account with the same address', () => {
    const accepted = { ...invitation, collaboratorAccountIds: [user.id] };
    expect(canManage(accepted, { ...user, id: 'user_other' })).toBe(false);
    expect(canManage(accepted, user)).toBe(true);
  });

  it('keeps the owner’s access', () => {
    expect(canManage(invitation, { ...user, id: invitation.ownerId })).toBe(true);
  });
});
