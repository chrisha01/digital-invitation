import type { Guest } from './types';

/** Legacy yes replies have no approval field and remain confirmed. */
export function isConfirmedAttendee(guest: Guest): boolean {
  return guest.status === 'yes' &&
    (guest.approvalStatus === undefined || guest.approvalStatus === 'approved');
}

export function isAwaitingApproval(guest: Guest): boolean {
  return guest.status === 'yes' && guest.approvalStatus === 'pending';
}

export function isWaitlisted(guest: Guest): boolean {
  return guest.status === 'yes' && guest.approvalStatus === 'waitlisted';
}

export function isBlockedFromCheckIn(guest: Guest): boolean {
  return guest.status === 'yes' && !isConfirmedAttendee(guest);
}
