import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUserFromRequest, type SessionUser } from '@/lib/auth';
import { hasDraftAccess } from '@/lib/draft-access';
import { newId } from '@/lib/defaults';
import { guestFromCopy } from '@/lib/guest-restore';
import { guestsOnPlan, PLAN_LABELS } from '@/lib/plan-caps';
import { clearParty, fitsCapacity, partySize, requestedPartySize } from '@/lib/rsvp-rules';
import { dropUnknownChairs } from '@/lib/seating';
import { isConfirmedAttendee } from '@/lib/rsvp-status';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import type { Guest, Invitation, RsvpApprovalStatus, RsvpStatus } from '@/lib/types';

const STATUSES: RsvpStatus[] = ['invited', 'yes', 'no', 'maybe'];
const APPROVAL_STATUSES: RsvpApprovalStatus[] = ['pending', 'approved', 'waitlisted', 'declined'];

type GuestAccess = (invitation: Invitation) => boolean;
type GuestContext = { params: Promise<{ id: string }> };

/** The caller may supply a user only after authenticating its own transport.
 * Web routes authenticate cookies exclusively and never interpret bearer headers. */
async function guestAccess(
  invitation: Invitation, id: string, request: Request, trustedUser?: SessionUser,
): Promise<GuestAccess | null> {
  const user = trustedUser ?? await currentUserFromRequest(request);
  if (user && canManage(invitation, user)) return (current) => canManage(current, user);
  // Mobile callers may not fall back to anonymous browser draft credentials.
  if (trustedUser || invitation.ownerId || !await hasDraftAccess(request, id)) return null;
  return (current) => !current.ownerId;
}

async function accessFor(id: string, request: Request, trustedUser?: SessionUser) {
  const invitation = await getInvitation(id);
  if (!invitation) return null;
  const access = await guestAccess(invitation, id, request, trustedUser);
  return access ? { invitation, access } : null;
}

async function respond(id: string, access: GuestAccess, mutate: (invitation: Invitation) => Guest | void) {
  let removed: Guest | void = undefined;
  try {
    const updated = await mutateInvitation(id, (invitation) => {
      if (!access(invitation)) throw new GuestAccessError();
      removed = mutate(invitation);
      if (invitation.seating) invitation.seating = dropUnknownChairs(invitation.seating, invitation.guests);
    });
    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ guests: updated.guests, removed });
  } catch (error) {
    if (error instanceof GuestCapacityError) return capacityError();
    if (error instanceof GuestWaitlistError) return NextResponse.json({ error: 'The waitlist is turned off for this event.' }, { status: 409 });
    if (error instanceof GuestMissingError) return NextResponse.json({ error: 'Guest not found' }, { status: 404 });
    if (error instanceof GuestAccessError) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    throw error;
  }
}

/** A guest waiting to reply, with only what a name and an address say about them. */
function blankGuest(name: string, email = '', household = '', tag = ''): Guest {
  return {
    id: newId('guest'),
    name,
    email,
    household,
    tag,
    status: 'invited',
    plusOnes: 0,
    adults: 0,
    children: 0,
    answers: {},
    message: '',
    respondedAt: null,
  };
}

/** Thrown inside the write transaction, so a refused row is rolled back. */
class GuestCapError extends Error {}
class GuestExistsError extends Error {}
class GuestCapacityError extends Error {}
class GuestWaitlistError extends Error {}
class GuestMissingError extends Error {}
class GuestAccessError extends Error {}

function capacityError() {
  return NextResponse.json({ error: 'That change would exceed the event capacity.' }, { status: 409 });
}

export async function postGuests(request: Request, ctx: GuestContext, trustedUser?: SessionUser) {
  const { id } = await ctx.params;
  const permission = await accessFor(id, request, trustedUser);
  if (!permission) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  const { invitation, access } = permission;

  // The ceiling is the invitation owner's, not the editor's: a co-host on a
  // larger plan must not be able to fill somebody else's free invitation.
  const plan = await ownerPlan(invitation.ownerId);
  const room = guestsOnPlan(plan);

  const body = (await request.json().catch(() => null)) as
    | {
        name?: string;
        email?: string;
        tag?: string;
        household?: string;
        add?: { name?: string; email?: string }[];
        restore?: Guest;
      }
    | null;

  // Undo path: put a removed guest back exactly as they were, keeping their id
  // so the personal link they were sent still works.
  const restore = guestFromCopy(body?.restore);
  if (body?.restore && !restore) {
    return NextResponse.json({ error: 'Nothing to restore.' }, { status: 400 });
  }

  const name = (body?.name ?? '').trim().slice(0, 120);

  // A pasted list arrives as one batch: the whole list is written together, so
  // an invitation that fills up refuses it rather than keeping half the names.
  const batch = (Array.isArray(body?.add) ? body.add : [])
    .map((row) => ({
      name: (row?.name ?? '').trim().slice(0, 120),
      email: (row?.email ?? '').trim().slice(0, 200),
    }))
    .filter((row) => row.name);

  if (!restore && !name && !batch.length) {
    return NextResponse.json({ error: 'A guest needs a name.' }, { status: 400 });
  }

  // The read, the ceiling and the push share the locked transaction: two taps
  // on the guest screen cannot both take the last place on the list.
  try {
    const updated = await mutateInvitation(id, (current) => {
      if (!access(current)) throw new GuestAccessError();
      if (restore) {
        if (current.guests.some((guest) => guest.id === restore.id)) throw new GuestExistsError();
        if (current.guests.length >= room) throw new GuestCapError();
        if (restore.status === 'yes' && !fitsCapacity(current, null, partySize(restore))) throw new GuestCapacityError();
        current.guests.push(restore);
        return;
      }

      if (current.guests.length >= room) throw new GuestCapError();
      if (batch.length) {
        if (current.guests.length + batch.length > room) throw new GuestCapError();
        for (const row of batch) current.guests.push(blankGuest(row.name, row.email));
        return;
      }
      const guest = blankGuest(
        name,
        (body?.email ?? '').trim().slice(0, 200),
        (body?.household ?? '').trim().slice(0, 80),
        (body?.tag ?? '').trim().slice(0, 60),
      );
      current.guests.push(guest);
    });

    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ guests: updated.guests });
  } catch (error) {
    if (error instanceof GuestAccessError) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (error instanceof GuestCapError) {
      return NextResponse.json(
        {
          error: `The ${PLAN_LABELS[plan]} plan caps each invitation at ${room} guests. ` +
            'A larger plan holds more.',
          plan,
          reason: 'guests',
          cap: room,
        },
        { status: 403 },
      );
    }
    if (error instanceof GuestCapacityError) return capacityError();
    if (error instanceof GuestExistsError) {
      return NextResponse.json({ error: 'That guest is already on the list.' }, { status: 409 });
    }
    throw error;
  }
}

export async function patchGuests(request: Request, ctx: GuestContext, trustedUser?: SessionUser) {
  const { id } = await ctx.params;
  const permission = await accessFor(id, request, trustedUser);
  if (!permission) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = (await request.json().catch(() => null)) as
    | { guestId?: string; patch?: Partial<Guest> }
    | null;
  if (!body?.guestId) return NextResponse.json({ error: 'Missing guest' }, { status: 400 });
  const patch = body.patch ?? {};
  const name = typeof patch.name === 'string' ? patch.name.trim().slice(0, 120) : undefined;
  if (name === '') return NextResponse.json({ error: 'A guest needs a name.' }, { status: 400 });

  return respond(id, permission.access, (invitation) => {
    const guest = invitation.guests.find((candidate) => candidate.id === body.guestId);
    if (!guest) throw new GuestMissingError();
    if (patch.status && STATUSES.includes(patch.status)) {
      if (patch.status === 'yes' && !isConfirmedAttendee(guest) &&
          !fitsCapacity(invitation, null, requestedPartySize(invitation.guests, { ...guest, status: 'yes' }))) {
        throw new GuestCapacityError();
      }
      guest.status = patch.status;
      guest.respondedAt = new Date().toISOString();
      if (patch.status === 'yes') {
        delete guest.approvalStatus;
        for (const companion of invitation.guests.filter((row) => row.companionOf === guest.id)) {
          delete companion.approvalStatus;
          companion.status = 'yes';
        }
      } else {
        delete guest.approvalStatus;
        clearParty(guest);
        invitation.guests = invitation.guests.filter((row) => row.companionOf !== guest.id);
      }
    }
    if (patch.approvalStatus && APPROVAL_STATUSES.includes(patch.approvalStatus)) {
      if (guest.status !== 'yes') {
        throw new GuestMissingError();
      }
      if (patch.approvalStatus === 'waitlisted' && invitation.settings.waitlistEnabled !== true) {
        throw new GuestWaitlistError();
      }
      if (patch.approvalStatus === 'approved' &&
          !fitsCapacity(invitation, guest.id, requestedPartySize(invitation.guests, guest))) {
        throw new GuestCapacityError();
      }
      guest.approvalStatus = patch.approvalStatus;
      for (const companion of invitation.guests.filter((row) => row.companionOf === guest.id)) {
        companion.status = 'yes';
        companion.approvalStatus = patch.approvalStatus;
      }
    }
    if (name !== undefined) guest.name = name;
    if (typeof patch.email === 'string') guest.email = patch.email.slice(0, 200);
    if (typeof patch.tag === 'string') guest.tag = patch.tag.slice(0, 60);
    if (typeof patch.household === 'string') guest.household = patch.household.slice(0, 80);
    if (typeof patch.dietary === 'string') guest.dietary = patch.dietary.slice(0, 300);
    if (typeof patch.accessibility === 'string')
      guest.accessibility = patch.accessibility.slice(0, 300);
  });
}

export async function deleteGuests(request: Request, ctx: GuestContext, trustedUser?: SessionUser) {
  const { id } = await ctx.params;
  const permission = await accessFor(id, request, trustedUser);
  if (!permission) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const guestId = new URL(request.url).searchParams.get('guestId');
  if (!guestId) return NextResponse.json({ error: 'Missing guest' }, { status: 400 });

  return respond(id, permission.access, (invitation) => {
    const index = invitation.guests.findIndex((guest) => guest.id === guestId);
    if (index < 0) throw new GuestMissingError();
    return invitation.guests.splice(index, 1)[0];
  });
}
