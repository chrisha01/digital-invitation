import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { isBlockedFromCheckIn } from '@/lib/rsvp-status';
import { mutateInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };
class CheckInError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const body = await readMobileInvitationBody(request);
    if (!body || typeof body !== 'object' || !('guestId' in body) || typeof body.guestId !== 'string' ||
        ('undo' in body && typeof body.undo !== 'boolean')) {
      return NextResponse.json({ error: 'Choose a guest to check in.' }, { status: 400, headers });
    }
    const guestId = body.guestId;
    const undo = 'undo' in body && body.undo === true;
    const { id } = await context.params;
    const updated = await mutateInvitation(id, invitation => {
      if (!canManage(invitation, user)) throw new CheckInError(404, 'Invitation not found.');
      const guest = invitation.guests.find(g => g.id === guestId);
      if (!guest) throw new CheckInError(404, 'Guest not found.');
      if (!undo && isBlockedFromCheckIn(guest)) throw new CheckInError(409, 'Only approved guests can check in.');
      if (undo) { guest.checkedInAt = null; guest.checkedInBy = undefined; }
      else if (!guest.checkedInAt) { guest.checkedInAt = new Date().toISOString(); guest.checkedInBy = user.name || user.email; }
    });
    if (!updated) return NextResponse.json({ error: 'Invitation not found.' }, { status: 404, headers });
    const guest = updated.guests.find(g => g.id === guestId);
    return NextResponse.json({ checkedInAt: guest?.checkedInAt ?? null }, { headers });
  } catch (error) {
    if (error instanceof CheckInError) return NextResponse.json({ error: error.message }, { status: error.status, headers });
    return NextResponse.json({ error: 'Could not update check-in.' }, { status: 503, headers });
  }
}
