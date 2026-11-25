import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUser } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { guestFromCopy } from '@/lib/guest-restore';
import { guestsOnPlan, PLAN_LABELS, planKey } from '@/lib/plan-caps';
import { clearParty } from '@/lib/rsvp-rules';
import { getInvitation, mutateInvitation } from '@/lib/store';
import type { Guest, Invitation, RsvpStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

const STATUSES: RsvpStatus[] = ['invited', 'yes', 'no', 'maybe'];

/** The guest list belongs to the invitation's owner, never to a guest link. */
async function owns(id: string): Promise<boolean> {
  const user = await currentUser();
  if (!user) return false;
  const invitation = await getInvitation(id);
  return Boolean(invitation && canManage(invitation, user));
}

async function respond(id: string, mutate: (invitation: Invitation) => void) {
  const updated = await mutateInvitation(id, mutate);
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ guests: updated.guests });
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await currentUser();
  const invitation = await getInvitation(id);
  if (!user || !invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // The plan's guest ceiling, read through the same rule the account page and
  // the create route use. Enforced here because this is where the list actually
  // grows; a free invitation cannot be filled past it from the guest screen.
  const plan = planKey(user.plan);
  const room = guestsOnPlan(plan);
  if (invitation.guests.length >= room) {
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

  const body = (await request.json().catch(() => null)) as
    | { name?: string; email?: string; tag?: string; household?: string; restore?: Guest }
    | null;

  // Undo path: put a removed guest back exactly as they were, keeping their id
  // so the personal link they were sent still works.
  const restore = guestFromCopy(body?.restore);
  if (body?.restore) {
    if (!restore) return NextResponse.json({ error: 'Nothing to restore.' }, { status: 400 });
    const current = await getInvitation(id);
    if (current?.guests.some((guest) => guest.id === restore.id)) {
      return NextResponse.json({ error: 'That guest is already on the list.' }, { status: 409 });
    }
    return respond(id, (invitation) => {
      invitation.guests.push(restore);
    });
  }

  const name = (body?.name ?? '').trim().slice(0, 120);
  if (!name) return NextResponse.json({ error: 'A guest needs a name.' }, { status: 400 });

  return respond(id, (invitation) => {
    const guest: Guest = {
      id: newId('guest'),
      name,
      email: (body?.email ?? '').trim().slice(0, 200),
      household: (body?.household ?? '').trim().slice(0, 80),
      tag: (body?.tag ?? '').trim().slice(0, 60),
      status: 'invited',
      plusOnes: 0,
      adults: 0,
      children: 0,
      answers: {},
      message: '',
      respondedAt: null,
    };
    invitation.guests.push(guest);
  });
}

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!(await owns(id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = (await request.json().catch(() => null)) as
    | { guestId?: string; patch?: Partial<Guest> }
    | null;
  if (!body?.guestId) return NextResponse.json({ error: 'Missing guest' }, { status: 400 });

  return respond(id, (invitation) => {
    const guest = invitation.guests.find((candidate) => candidate.id === body.guestId);
    if (!guest) return;
    const patch = body.patch ?? {};
    if (patch.status && STATUSES.includes(patch.status)) {
      guest.status = patch.status;
      guest.respondedAt = new Date().toISOString();
      if (patch.status !== 'yes') clearParty(guest);
    }
    if (typeof patch.name === 'string') guest.name = patch.name.slice(0, 120);
    if (typeof patch.email === 'string') guest.email = patch.email.slice(0, 200);
    if (typeof patch.tag === 'string') guest.tag = patch.tag.slice(0, 60);
    if (typeof patch.household === 'string') guest.household = patch.household.slice(0, 80);
    if (typeof patch.dietary === 'string') guest.dietary = patch.dietary.slice(0, 300);
    if (typeof patch.accessibility === 'string')
      guest.accessibility = patch.accessibility.slice(0, 300);
  });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!(await owns(id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const guestId = new URL(request.url).searchParams.get('guestId');
  if (!guestId) return NextResponse.json({ error: 'Missing guest' }, { status: 400 });

  return respond(id, (invitation) => {
    invitation.guests = invitation.guests.filter((guest) => guest.id !== guestId);
  });
}
