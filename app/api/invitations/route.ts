import { NextResponse, type NextRequest } from 'next/server';
import { currentUserFromRequest, readSession, SESSION_COOKIE } from '@/lib/auth';
import { buildInvitation } from '@/lib/defaults';
import {
  PLAN_LABELS,
  planCap,
  planKey,
} from '@/lib/plan-caps';
import { myInvitations } from '@/lib/my-invitations';
import { putInvitationWithinCap } from '@/lib/store';
import { createDraftCredential, setDraftCookie } from '@/lib/draft-access';
import { rateGate } from '@/lib/rate-limit';
import { randomBytes } from 'node:crypto';
import { parseGuestInfo } from '@/lib/guest-info';
import { canAttachGiftImages } from '@/lib/images';
import { isLegacyPublicImageUrl } from '@/lib/storage';
import { getAccountSettings, validTimeZone } from '@/lib/account-settings';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await currentUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  // Everything this person may manage, each row saying whether they own it.
  return NextResponse.json({ invitations: await myInvitations(user.id) });
}

export async function POST(request: NextRequest) {
  const user = await readSession(request.cookies.get(SESSION_COOKIE)?.value);

  const body = (await request.json().catch(() => null)) as {
    quickSetup?: boolean;
    design?: string;
    title?: string;
    occasion?: string;
    startsAt?: string;
    timeZone?: string;
    location?: string;
    discoverabilityArea?: string;
    host?: string;
    description?: string;
    dressCode?: string;
    visibility?: string;
    guestInfo?: unknown;
  } | null;
  const guestInfo = parseGuestInfo(body?.guestInfo);
  if (!guestInfo.ok) return NextResponse.json({ error: guestInfo.error }, { status: 400 });
  if (!canAttachGiftImages(guestInfo.value, user?.id ?? null, user?.id ?? null)) {
    return NextResponse.json({ error: 'Choose gift photos uploaded by your account.' }, { status: 403 });
  }
  const visibility = body?.visibility;
  if (visibility !== undefined && visibility !== 'private') {
    return NextResponse.json({ error: 'Invitations are private. Set public visibility in the Event Page editor.' }, { status: 400 });
  }
  const invitation = buildInvitation(body?.design);
  invitation.settings.visibility = 'private';
  if (Object.keys(guestInfo.value).length) invitation.event.guestInfo = guestInfo.value;
  if (invitation.settings.visibility === 'private' && guestInfo.value.registryImage &&
      isLegacyPublicImageUrl(guestInfo.value.registryImage)) {
    return NextResponse.json({
      error: 'Replace the public registry image with a private upload before creating a private invitation.',
    }, { status: 400 });
  }
  if (body?.quickSetup) {
    const timeZone = (typeof body.timeZone === 'string' && body.timeZone.trim()) ||
      (user ? (await getAccountSettings(user.id))?.timeZone : null) || 'UTC';
    if (!validTimeZone(timeZone)) {
      return NextResponse.json({ error: 'Choose a valid event timezone.' }, { status: 400 });
    }
    invitation.title = 'Untitled invitation';
    invitation.event = {
      ...invitation.event,
      timeZone,
      title: 'Your event',
      host: '',
      startsAt: '',
      endsAt: '',
      location: '',
      address: '',
      description: '',
      dressCode: '',
    };
    for (const layer of invitation.card.layers) {
      if (['Hosts', 'Occasion', 'Date', 'Time', 'Venue', 'Address'].includes(layer.name)) {
        layer.text = '';
        layer.visible = false;
      }
    }
    if (typeof body.description === 'string') invitation.event.description = body.description.trim().slice(0, 1000);
    if (typeof body.dressCode === 'string') invitation.event.dressCode = body.dressCode.trim().slice(0, 160);
  }
  const title = body?.title?.trim().slice(0, 100);
  const location = body?.location?.trim().slice(0, 160);
  const host = body?.host?.trim().slice(0, 100);
  if (title) {
    invitation.title = title;
    invitation.event.title = title;
    if (body?.quickSetup) {
      const titleLayer = invitation.card.layers.find((layer) => layer.name === 'Hosts');
      if (titleLayer) {
        titleLayer.text = title;
        titleLayer.visible = true;
      }
    }
  }
  const occasion = body?.occasion?.trim().slice(0, 100);
  const occasionLayer = invitation.card.layers.find((layer) => layer.name === 'Occasion');
  if (occasionLayer && body?.quickSetup) {
    occasionLayer.text = occasion ?? '';
    occasionLayer.visible = Boolean(occasion);
  }
  if (host) {
    invitation.event.host = host;
    const hostsLayer = body?.quickSetup ? null : invitation.card.layers.find((layer) => layer.name === 'Hosts');
    if (hostsLayer) {
      hostsLayer.text = host;
      hostsLayer.visible = true;
    }
  }
  if (location) {
    invitation.event.location = location;
    const venueLayer = invitation.card.layers.find((layer) => layer.name === 'Venue');
    if (venueLayer) {
      venueLayer.text = location;
      venueLayer.visible = true;
    }
  }
  if (body?.startsAt) {
    // datetime-local values are wall time with no timezone. Creation clients
    // convert them to an ISO instant and send their IANA timezone separately,
    // so the database and every server can persist the same event instant.
    const startsValue = typeof body.startsAt === 'string' ? body.startsAt : '';
    const hasExplicitOffset = /(?:Z|[+-]\d{2}:\d{2})$/i.test(startsValue);
    const startsAt = hasExplicitOffset ? new Date(startsValue) : null;
    const timeZone = (typeof body.timeZone === 'string' && body.timeZone.trim()) ||
      (user ? (await getAccountSettings(user.id))?.timeZone : null) || 'UTC';
    let formatter: Intl.DateTimeFormat | null = null;
    try {
      formatter = new Intl.DateTimeFormat('en-US', { timeZone });
      formatter.format(new Date(0));
    } catch {
      formatter = null;
    }
    if (!startsAt || Number.isNaN(startsAt.getTime()) || !formatter) {
      return NextResponse.json({ error: 'Choose a valid event date, time, and timezone.' }, { status: 400 });
    }
    if (startsAt && formatter) {
      invitation.event.timeZone = timeZone;
      invitation.event.startsAt = startsAt.toISOString();
      invitation.event.endsAt = new Date(startsAt.getTime() + 4 * 60 * 60 * 1000).toISOString();
      invitation.settings.deadline = null;
      const dateLayer = invitation.card.layers.find((layer) => layer.name === 'Date');
      const timeLayer = invitation.card.layers.find((layer) => layer.name === 'Time');
      const localMinute = new Intl.DateTimeFormat('en-US', {
        timeZone, minute: 'numeric',
      }).format(startsAt);
      if (dateLayer) dateLayer.text = startsAt.toLocaleDateString('en-US', {
        weekday: 'long', month: 'long', day: 'numeric', timeZone,
      });
      if (timeLayer) timeLayer.text = startsAt.toLocaleTimeString('en-US', {
        hour: 'numeric', minute: localMinute === '0' ? undefined : '2-digit', timeZone,
      });
      if (dateLayer) dateLayer.visible = true;
      if (timeLayer) timeLayer.visible = true;
    }
  }
  if (!user) {
    const gate = await rateGate(request, 'anonymous-invitation-create', 8, 60 * 60 * 1000);
    if (!gate.ok) return gate.response;
    try {
      // Legacy invitation IDs have only 32 bits of entropy. Anonymous links
      // are public bearer links until claimed, so mint a much stronger ID.
      invitation.id = `inv_${randomBytes(16).toString('hex')}`;
      const { secret } = await createDraftCredential(invitation);
      const response = NextResponse.json({ invitation }, { status: 201 });
      setDraftCookie(response, invitation.id, secret);
      return gate.applyCookie(response);
    } catch (error) {
      console.error('Error creating anonymous invitation:', error instanceof Error ? error.message : error);
      return gate.applyCookie(NextResponse.json(
        { error: 'Failed to start an invitation. Please try again.' },
        { status: 500 },
      ));
    }
  }

  const plan = planKey(user.plan);
  invitation.ownerId = user.id;

  // Designs are open on every plan; invitation and guest caps remain enforced
  // by the account's plan below.

  const cap = planCap(plan);
  try {
    const success = await putInvitationWithinCap(invitation, cap);
    if (!success) {
      return NextResponse.json(
        {
          error: `The ${PLAN_LABELS[plan]} plan holds ${cap} ${
            cap === 1 ? 'invitation' : 'invitations'
          }. Delete one to start another, or ask for a larger plan.`,
          plan,
          cap,
        },
        { status: 403 },
      );
    }
  } catch (error) {
    console.error('Error creating invitation:', error);
    return NextResponse.json(
      {
        error: 'Failed to create invitation. Please try again.'
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ invitation }, { status: 201 });
}
