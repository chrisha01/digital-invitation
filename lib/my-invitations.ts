import { listInvitations, listSharedInvitations } from './store';
import type { InvitationSummary } from './types';

/** A row in someone's list, and how they came to manage it. */
export type MyInvitation = InvitationSummary & { role: 'owner' | 'co-host' };

/**
 * Every invitation one person can manage, each saying whether they own it.
 *
 * The invitations dashboard, account page and invitations API share this list
 * so they agree on which invitations each person can manage.
 *
 * An invitation someone both owns and co-hosts is theirs as the owner: the
 * role decides what the page offers, and only an owner may delete.
 */
export function withRoles(
  owned: InvitationSummary[],
  shared: InvitationSummary[],
): MyInvitation[] {
  const ownedIds = new Set(owned.map((invitation) => invitation.id));
  return [
    ...owned.map((invitation) => ({ ...invitation, role: 'owner' as const })),
    ...shared
      .filter((invitation) => !ownedIds.has(invitation.id))
      .map((invitation) => ({ ...invitation, role: 'co-host' as const })),
  ];
}

/** Read both lists live so writes do not depend on Next.js cache invalidation. */
export async function myInvitations(userId: string): Promise<MyInvitation[]> {
  const [owned, shared] = await Promise.all([
    listInvitations(userId),
    listSharedInvitations(userId),
  ]);
  return withRoles(owned, shared);
}
