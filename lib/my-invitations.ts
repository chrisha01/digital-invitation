import { unstable_cache } from 'next/cache';
import { INVITATION_LIST_TAG, listInvitations, listSharedInvitations } from './store';
import type { InvitationSummary } from './types';

/** A row in someone's list, and how they came to manage it. */
export type MyInvitation = InvitationSummary & { role: 'owner' | 'co-host' };

/** The safety net for writes that bypass the app: db:import, psql. */
const CACHE_SECONDS = 300;

/**
 * Every invitation one person can manage, each saying whether they own it.
 *
 * This is the only place that answers "which invitations are mine". The app
 * home, the web home, the account page and the invitations API all read it, so
 * a co-host cannot be visible on one surface and missing on another — which is
 * exactly what happened while each page ran its own query.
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

/** Both halves in one round trip; the role is added on the way out. */
export async function myInvitations(userId: string, email: string): Promise<MyInvitation[]> {
  const [owned, shared] = await Promise.all([
    listInvitations(userId),
    listSharedInvitations(email),
  ]);
  return withRoles(owned, shared);
}

/**
 * The list, kept in Next's data cache.
 *
 * The pages are `force-dynamic` because they depend on who is signed in, and
 * without this every visit re-ran two summary queries per person. Both
 * arguments are part of the cache key, so one person's list can never be served
 * to another. Every write to an invitation clears the tag from lib/store.ts, so
 * the next view after a change — including a co-host being added or removed —
 * re-queries.
 */
export const cachedMyInvitations = unstable_cache(myInvitations, ['my-invitations'], {
  tags: [INVITATION_LIST_TAG],
  revalidate: CACHE_SECONDS,
});
