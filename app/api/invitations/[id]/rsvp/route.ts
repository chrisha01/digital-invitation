import { randomUUID } from 'node:crypto';
import { after, NextResponse } from 'next/server';
import { newId } from '@/lib/defaults';
import { guestToken, REPLY_COOKIE, verifyGuestToken } from '@/lib/guest-token';
import { recordReplyNotification } from '@/lib/host-notifications';
import { dispatchHostPush } from '@/lib/host-push';
import { replyCompanions } from '@/lib/guest-view';
import { guestsOnPlan } from '@/lib/plan-caps';
import { rateGate } from '@/lib/rate-limit';
import { clampCount, fitsCapacity, guestForReply, rsvpClosedReason } from '@/lib/rsvp-rules';
import { getInvitation, isExpiredInvitationDraft, mutateInvitation, ownerPlan } from '@/lib/store';
import type { RsvpStatus } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * This endpoint is public — guests reply without signing in — so the cap has to
 * stop a script while still leaving a whole venue's shared wifi comfortable.
 * Browsers are keyed on their own id, so 120 replies per ten minutes is far
 * beyond any single guest and still only a trickle for a script.
 */
const RSVPS_PER_WINDOW = 120;
const WINDOW_MS = 10 * 60 * 1000;

class RsvpError extends Error {
  status: number;
  waitlistAvailable: boolean;
  constructor(message: string, status: number, waitlistAvailable = false) {
    super(message);
    this.status = status;
    this.waitlistAvailable = waitlistAvailable;
  }
}

type Body = {
  name?: string;
  email?: string;
  household?: string;
  dietary?: string;
  accessibility?: string;
  phone?: string;
  smsConsent?: boolean;
  attending?: string;
  plusOnes?: number;
  adults?: number;
  children?: number;
  answers?: Record<string, string>;
  message?: string;
  guestId?: string;
  /** Signature from this guest's personal link; an id without one proves nothing. */
  guestToken?: string;
  companions?: string[];
  joinWaitlist?: boolean;
};

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const gate = await rateGate(request, `rsvp:${id}`, RSVPS_PER_WINDOW, WINDOW_MS);
  if (!gate.ok) return gate.response;

  const body = (await request.json().catch(() => null)) as Body | null;

  const name = (body?.name ?? '').trim().slice(0, 120);
  const email = (body?.email ?? '').trim().slice(0, 200);
  // Keep dialling characters only, so a pasted number stores cleanly.
  const phone = (body?.phone ?? '')
    .replace(/[^\d+()\-\s]/g, '')
    .trim()
    .slice(0, 32);
  const attending = body?.attending;

  if (phone && phone.replace(/\D/g, '').length < 7) {
    return NextResponse.json({ error: 'That mobile number looks incomplete.' }, { status: 400 });
  }

  if (!name) return NextResponse.json({ error: 'Please tell us your name.' }, { status: 400 });
  if (attending !== 'yes' && attending !== 'no' && attending !== 'maybe') {
    return NextResponse.json({ error: 'Please choose a reply.' }, { status: 400 });
  }

  // The guest id is printed on every pass and was in the public page, so on its
  // own it names nobody: only a link this server signed may speak for a row.
  const signedGuestId =
    typeof body?.guestId === 'string' && body.guestId && (await verifyGuestToken(id, body.guestId, body.guestToken))
      ? body.guestId
      : null;

  // This endpoint is public, so the plan ceiling has to come from the owner on
  // the row. Read before the write; enforced inside the transaction below, so a
  // reply cannot add the row that takes a free invitation past its limit.
  const stored = await getInvitation(id);
  if (await isExpiredInvitationDraft(id)) {
    return gate.applyCookie(NextResponse.json(
      { error: 'This invitation has expired.' },
      { status: 404, headers: { 'cache-control': 'private, no-store' } },
    ));
  }
  if (
    stored?.settings.visibility === 'private' &&
    (!signedGuestId || !stored.guests.some((guest) => guest.id === signedGuestId))
  ) {
    return gate.applyCookie(NextResponse.json(
      { error: 'This event is private. Use your personal invitation link to reply.' },
      { status: 404, headers: { 'cache-control': 'private, no-store' } },
    ));
  }
  const room = guestsOnPlan(await ownerPlan(stored?.ownerId));

  let savedGuestId: string | null = null;
  let notificationCreated = false;

  try {
    const updated = await mutateInvitation(id, async (invitation, client) => {
      const closed = rsvpClosedReason(invitation);
      if (closed) {
        throw new RsvpError(
          closed === 'disabled'
            ? 'This invitation is not collecting RSVPs.'
            : 'RSVPs for this event have closed.',
          403,
        );
      }

      const answers = Object.fromEntries(
        Object.entries(body?.answers ?? {})
          .filter(([key]) => invitation.settings.questions.some((q) => q.id === key))
          .map(([key, value]) => [key, String(value).slice(0, 500)]),
      );

      let guest = guestForReply(invitation.guests, signedGuestId);
      if (signedGuestId && !guest) {
        throw new RsvpError('This personal link is no longer on the guest list.', 404);
      }

      if (!guest) {
        guest = {
          id: `guest_${randomUUID()}`,
          name,
          email,
          tag: '',
          status: 'invited',
          plusOnes: 0,
          adults: 0,
          children: 0,
          answers: {},
          message: '',
          respondedAt: null,
        };
        invitation.guests.push(guest);
      }

      // A typed name is not proof of identity, so it never renames an existing
      // row: only the holder of that guest's own link may change the name.
      if (signedGuestId) guest.name = name;
      if (email) guest.email = email;
      guest.household = (body?.household ?? '').trim().slice(0, 80) || guest.household || '';
      guest.dietary = (body?.dietary ?? '').trim().slice(0, 300);
      guest.accessibility = (body?.accessibility ?? '').trim().slice(0, 300);
      guest.phone = phone;
      guest.smsConsent = phone ? Boolean(body?.smsConsent) : false;

      const status = attending as Exclude<RsvpStatus, 'invited'>;
      const previousStatus = guest.status;
      const notifyHost = !guest.respondedAt || previousStatus !== status;
      notificationCreated = notifyHost;
      const previousApproval = guest.approvalStatus;
      const wasYes = previousStatus === 'yes';
      const alreadyAttending = signedGuestId === guest.id && wasYes && status === 'yes';
      const preserveParty = alreadyAttending && previousApproval !== 'declined' && !body?.joinWaitlist &&
        body?.plusOnes === undefined && body?.adults === undefined && body?.children === undefined &&
        body?.companions === undefined;
      guest.status = status;
      guest.answers = answers;
      guest.message = (body?.message ?? '').slice(0, 2000);
      guest.respondedAt = new Date().toISOString();
      savedGuestId = guest.id;
      if (status !== 'yes') delete guest.approvalStatus;
      if (preserveParty) {
        if (notifyHost) await recordReplyNotification(client, invitation, guest.name, status);
        return;
      }

      const headcount = invitation.settings.headcount;
      const companions = invitation.guests.filter((row) => row.companionOf === guest!.id);
      const savedCount = Math.max(companions.length, guest.plusOnes);
      // The form can show an existing count above a newly lowered limit. A
      // name-only change must not turn that displayed count into a reduction.
      const keepsSavedCount = alreadyAttending && body?.plusOnes === savedCount;
      const plusOnes = invitation.settings.allowPlusOnes
        ? keepsSavedCount ? savedCount : clampCount(body?.plusOnes, 0, invitation.settings.maxPlusOnes)
        : 0;
      const adults = headcount ? clampCount(body?.adults, 1, 20) : 1;
      const children = headcount ? clampCount(body?.children, 0, 20) : 0;

      // Each named companion becomes their own guest row, so a plus-one can be
      // renamed and seated in a chair of their own.
      const size = status === 'yes' ? (headcount ? Math.max(1, adults + children) : 1 + plusOnes) : 0;
      const wantedCompanions =
        status === 'yes' && !headcount && invitation.settings.allowPlusOnes ? plusOnes : 0;
      const addedRows = Math.max(0, wantedCompanions - companions.length);
      const planHasRoom = invitation.guests.length + addedRows <= room;
      if (status === 'yes' && body?.joinWaitlist && !planHasRoom) {
        throw new RsvpError('This invitation has reached its guest-list limit, so there is no room to add a waitlist entry.', 409);
      }

      let approvalStatus = status === 'yes' ? previousApproval : undefined;
      if (status === 'yes') {
        const fits = fitsCapacity(invitation, guest.id, size);
        const wasConfirmed = wasYes && (previousApproval === undefined || previousApproval === 'approved');
        if (wasConfirmed && !fits) {
          if (invitation.settings.waitlistEnabled !== true) {
            throw new RsvpError(
              'Your updated party size does not fit. Your current confirmed party size was kept; contact the host if it needs to change.',
              409,
            );
          }
          if (!body?.joinWaitlist) {
            throw new RsvpError(
              'Your updated party size does not fit. Keep your current reply, or join the waitlist for this new party size.',
              409,
              planHasRoom,
            );
          }
          if (invitation.settings.waitlistEnabled !== true) {
            throw new RsvpError('The waitlist is closed. Your current reply was kept.', 409);
          }
          approvalStatus = 'waitlisted';
        } else if (previousApproval === 'waitlisted') {
          approvalStatus = 'waitlisted';
        } else if (previousApproval === 'pending') {
          approvalStatus = 'pending';
        } else if (!wasConfirmed) {
          if (!fits) {
            if (invitation.settings.waitlistEnabled !== true) {
              throw new RsvpError('Sorry — this event is full. Please contact the host.', 409);
            }
            if (!body?.joinWaitlist) {
              throw new RsvpError(
                'This event is full. You can join the waitlist instead.',
                409,
                planHasRoom,
              );
            }
            if (invitation.settings.waitlistEnabled !== true) {
              throw new RsvpError('The waitlist is closed. Please contact the host.', 409);
            }
            approvalStatus = 'waitlisted';
          } else {
            approvalStatus = invitation.settings.requireApproval ? 'pending' : undefined;
          }
        }
      }
      if (approvalStatus) guest.approvalStatus = approvalStatus;
      else delete guest.approvalStatus;

      // A reply may add this guest's row and the plus-one rows they name. The
      // owner's plan caps every row on the invitation, so a free invitation
      // cannot be grown past it by replying instead of by the guest screen.
      if (invitation.guests.length + addedRows > room) {
        throw new RsvpError(
          'Sorry — this invitation has reached its guest limit. Please contact the host directly.',
          409,
        );
      }

      guest.plusOnes = 0;
      guest.adults = status === 'yes' ? adults : 0;
      guest.children = status === 'yes' ? children : 0;
      if (status === 'yes' && !headcount && invitation.settings.allowPlusOnes) {
        const wanted = plusOnes;
        const names = Array.from({ length: wanted }, (_, index) => {
          const supplied = body?.companions?.[index];
          return typeof supplied === 'string'
            ? supplied.trim().slice(0, 120) || `Guest of ${guest!.name}`
            : companions[index]?.name ?? `Guest of ${guest!.name}`;
        });

        for (const stale of companions.slice(wanted)) {
          invitation.guests = invitation.guests.filter((row) => row.id !== stale.id);
        }

        companions.slice(0, wanted).forEach((row, index) => {
          row.name = names[index];
          // Keep the same row, including its own answers, contact and check-in.
          if (row.status !== 'yes') row.respondedAt = guest!.respondedAt;
          row.status = 'yes';
          if (approvalStatus) row.approvalStatus = approvalStatus;
          else delete row.approvalStatus;
          row.adults = 1;
          row.children = 0;
          row.plusOnes = 0;
        });

        for (let index = companions.length; index < wanted; index += 1) {
          invitation.guests.push({
            id: newId('guest'),
            name: names[index],
            email: '',
            tag: `Plus one of ${guest!.name}`,
            status: 'yes',
            ...(approvalStatus ? { approvalStatus } : {}),
            plusOnes: 0,
            adults: 1,
            children: 0,
            answers: {},
            message: '',
            respondedAt: new Date().toISOString(),
            companionOf: guest!.id,
          });
        }
      } else {
        invitation.guests = invitation.guests.filter((row) => row.companionOf !== guest!.id);
      }
      if (notifyHost) await recordReplyNotification(client, invitation, guest.name, status);
    });

    if (!updated) return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    // Delivery is best effort here. The durable queue can be retried by the cron job.
    if (notificationCreated) after(async () => { await dispatchHostPush().catch(() => undefined); });

    const saved = updated.guests.find((g) => g.id === savedGuestId) ?? null;
    // Hand back a signature for the row this reply went into, so a correction
    // later in the same visit is recognised as that guest rather than starting a
    // second row. It grants nothing beyond the row the caller just wrote.
    const token = saved ? await guestToken(id, saved.id) : null;
    const response = NextResponse.json({
      guest: saved,
      guestToken: token,
      replyCompanions: saved ? replyCompanions(updated.guests, saved) : [],
    }, { headers: { 'cache-control': 'private, no-store' } });
    if (!signedGuestId && saved && token) {
      // Only a new reply on the generic flow sets the browser's default.
      // Visiting or replying on a different personal link must not replace it.
      response.cookies.set(REPLY_COOKIE, `${saved.id}.${token}`, {
        path: `/i/${encodeURIComponent(id)}`,
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return gate.applyCookie(response);
  } catch (error) {
    if (error instanceof RsvpError) {
      return gate.applyCookie(
        NextResponse.json({
          error: error.message,
          ...(error.waitlistAvailable ? { waitlistAvailable: true } : {}),
        }, { status: error.status }),
      );
    }
    return gate.applyCookie(
      NextResponse.json({ error: 'Could not save your reply.' }, { status: 500 }),
    );
  }
}
