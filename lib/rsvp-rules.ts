import type { Guest, Invitation } from './types';
import { isConfirmedAttendee } from './rsvp-status';

/**
 * The reply rules, kept apart from the route that stores them.
 *
 * The endpoint needs Postgres, a rate limit and a request body; none of those
 * are part of the rules themselves. Everything here is a pure function of its
 * arguments, so the rules in REQUIREMENTS.md §4 can be checked without a server.
 */

/** Whole numbers inside a range; anything unusable becomes the minimum. */
export function clampCount(value: unknown, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

/** One head per attending guest: the people named, or the guest plus their plus-ones. */
export const partySize = (guest: Guest): number =>
  isConfirmedAttendee(guest) ? Math.max(1, guest.adults + guest.children, 1 + guest.plusOnes) : 0;

/** Requested seats for a reply row, including separately named companions. */
export function requestedPartySize(guests: Guest[], guest: Guest): number {
  const primary = guest.status === 'yes'
    ? Math.max(1, guest.adults + guest.children, 1 + guest.plusOnes)
    : 0;
  const companions = guests
    .filter((candidate) => candidate.companionOf === guest.id)
    .reduce((sum, candidate) => sum + Math.max(1, candidate.adults + candidate.children, 1 + candidate.plusOnes), 0);
  return primary + companions;
}

/** A decline or a maybe keeps no party, so a later yes cannot inherit stale counts. */
export function clearParty(guest: Guest): void {
  guest.plusOnes = 0;
  guest.adults = 0;
  guest.children = 0;
}

/** Identity is proven by an invitation-scoped signature, never by contact details. */
export function guestForReply(guests: Guest[], signedId: string | null): Guest | undefined {
  return signedId ? guests.find((row) => row.id === signedId) : undefined;
}

/** Seats already committed, ignoring the replying row and the plus-ones it brought. */
export function seatsTaken(guests: Guest[], excludeGuestId: string | null): number {
  return guests
    .filter((candidate) => candidate.id !== excludeGuestId && candidate.companionOf !== excludeGuestId)
    .reduce((sum, candidate) => sum + partySize(candidate), 0);
}

/** Whether a party of this size still fits; no capacity set means no limit. */
export function fitsCapacity(invitation: Invitation, guestId: string | null, size: number): boolean {
  const capacity = invitation.settings.capacity;
  if (!capacity) return true;
  return seatsTaken(invitation.guests, guestId) + size <= capacity;
}

/** Why replies are not open right now, if they are not. */
export function rsvpClosedReason(
  invitation: Invitation,
  now = Date.now(),
): 'disabled' | 'deadline' | null {
  if (!invitation.settings.collectRsvp) return 'disabled';
  const deadline = invitation.settings.deadline;
  if (deadline && new Date(deadline).getTime() < now) return 'deadline';
  return null;
}
