import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { checkInCounts, readCheckInCode } from '@/lib/checkin';
import { isBlockedFromCheckIn } from '@/lib/rsvp-status';
import { getInvitation, mutateInvitation } from '@/lib/store';
import type { Invitation } from '@/lib/types';

export const dynamic = 'force-dynamic';

class CheckInApprovalError extends Error {}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await currentUserFromRequest(request);
  const body = (await request.json().catch(() => null)) as
    | { code?: string; guestId?: string; undo?: boolean }
    | null;

  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const guestId = body?.guestId?.trim() || readCheckInCode(body?.code ?? '', id);
  if (!guestId) return NextResponse.json({ error: 'Scan a pass or type a name.' }, { status: 400 });
  const requestedGuest = invitation.guests.find((guest) => guest.id === guestId);
  if (!requestedGuest) {
    return NextResponse.json({ error: 'That pass is not on this guest list.' }, { status: 404 });
  }
  if (isBlockedFromCheckIn(requestedGuest)) {
    return NextResponse.json({ error: 'Only approved guests can check in.' }, { status: 409 });
  }

  let updated: Invitation | null;
  try {
    updated = await mutateInvitation(id, (current) => {
      const guest = current.guests.find((candidate) => candidate.id === guestId);
      if (!guest) return;
      if (!body?.undo && isBlockedFromCheckIn(guest)) throw new CheckInApprovalError();
      if (body?.undo) {
        guest.checkedInAt = null;
        guest.checkedInBy = undefined;
      } else {
        guest.checkedInAt = new Date().toISOString();
        guest.checkedInBy = user?.name || user?.email || 'Door team';
      }
    });
  } catch (error) {
    if (error instanceof CheckInApprovalError) {
      return NextResponse.json({ error: 'Only approved guests can check in.' }, { status: 409 });
    }
    throw error;
  }

  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  return NextResponse.json({
    guests: updated.guests,
    counts: checkInCounts(updated),
    guest: updated.guests.find((guest) => guest.id === guestId) ?? null,
  });
}
