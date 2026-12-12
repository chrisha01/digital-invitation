import type { Invitation } from './types';
import { verifyGuestToken } from './guest-token';
import { isExpiredInvitationDraft } from './store';

/** A guest ID alone is never enough to open an invite-only event. */
export async function verifiedInvitationGuest(
  invitation: Invitation,
  guestId: string | null | undefined,
  token: string | null | undefined,
) {
  if (await isExpiredInvitationDraft(invitation.id)) return null;
  if (!guestId || !(await verifyGuestToken(invitation.id, guestId, token))) return null;
  return invitation.guests.find((guest) => guest.id === guestId) ?? null;
}

/** Link-only and public invitations keep the old link behavior. */
export async function canViewInvitation(
  invitation: Invitation,
  guestId: string | null | undefined,
  token: string | null | undefined,
): Promise<boolean> {
  if (invitation.settings.visibility !== 'private') return true;
  return Boolean(await verifiedInvitationGuest(invitation, guestId, token));
}
