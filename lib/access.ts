import type { Invitation } from './types';
import type { SessionUser } from './auth';

/** Only an accepted, mailbox-proven grant bound to this account counts. */
export function isCollaborator(invitation: Invitation, user: SessionUser): boolean {
  return invitation.collaboratorAccountIds?.includes(user.id) === true;
}

export function isOwner(invitation: Invitation, user: SessionUser | null): boolean {
  return Boolean(user && invitation.ownerId === user.id);
}

/** Owners and co-hosts can see replies, seat guests and send texts. */
export function canManage(invitation: Invitation, user: SessionUser | null): boolean {
  if (!user) return false;
  return isOwner(invitation, user) || isCollaborator(invitation, user);
}
