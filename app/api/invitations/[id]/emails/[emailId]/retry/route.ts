import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import { canManage, isOwner } from '@/lib/access';
import { currentUserFromRequest, getUserById } from '@/lib/auth';
import { authEmailOrigin } from '@/lib/auth-origin';
import { pendingCoHostNonce } from '@/lib/co-host-grants';
import { coHostNotice, coHostNoticeText, sendCoHostNotice } from '@/lib/co-host-notice';
import { coHostAcceptLink } from '@/lib/co-host-token';
import { emailSetup, emailSubmissionUncertain, looksLikeEmail, sendEmail, type EmailSetup } from '@/lib/email';
import { guestUpdateEmail } from '@/lib/email-templates';
import { guestLink } from '@/lib/guest-token';
import { getInvitation, mutateInvitation } from '@/lib/store';
import type { EmailBlast, EmailFailure, Guest } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** A refusal the route can answer with as-is. */
type Refusal = { status: number; error: string };

const sendingOff: Refusal = {
  status: 501,
  error: 'Sending is off until an email provider is connected.',
};

/** Sends the note to its one co-host again. */
async function retryCoHost(
  blast: EmailBlast,
  input: { invitationId: string; replyTo?: string; ownerId: string; hostName: string; title: string },
): Promise<EmailBlast | Refusal> {
  const recipient = blast.recipient;
  if (!recipient) {
    return {
      status: 409,
      error: 'That notice was recorded before retries existed. Remove and re-add the co-host to send it again.',
    };
  }
  const nonce = await pendingCoHostNonce(input.invitationId, input.ownerId, recipient);
  if (!nonce) return { status: 409, error: 'There is no pending co-host invitation for this address.' };
  if (!emailSetup().provider) return sendingOff;
  const origin = authEmailOrigin();
  if (!origin) return { status: 503, error: 'Co-host invitations are unavailable until the site URL is configured.' };

  const link = await coHostAcceptLink(origin, input.invitationId, nonce);
  const notice = coHostNotice({
    email: recipient, link, hostName: input.hostName, hostEmail: input.replyTo ?? '', title: input.title,
  });
  const outcome = await sendCoHostNotice({
    ...notice,
    subject: blast.subject,
    intro: blast.body,
    text: coHostNoticeText({ intro: blast.body, link, email: recipient }),
  });

  // A successful retry replaces the old reason rather than leaving it behind.
  const { detail: _previous, ...rest } = blast;
  return {
    ...rest,
    sentAt: new Date().toISOString(),
    status: outcome.status,
    delivered: outcome.status === 'sent' ? 1 : 0,
    failed: outcome.status === 'failed' ? 1 : 0,
    ...(outcome.detail ? { detail: outcome.detail } : {}),
  };
}

/**
 * Sends a guest blast again to the guests it missed and nobody else: the row
 * keeps which guests failed, and the personal links are rebuilt here, so a
 * retry cannot duplicate a message somebody already has.
 */
async function retryGuests(
  blast: EmailBlast,
  input: {
    setup: EmailSetup;
    invitationId: string;
    guests: Guest[];
    replyTo?: string;
  },
): Promise<EmailBlast | Refusal> {
  const owed = blast.failures ?? [];
  if (!owed.length) {
    return { status: 400, error: 'Nothing in that send failed, so there is nothing to retry.' };
  }

  const byId = new Map(input.guests.map((guest) => [guest.id, guest]));
  const targets = owed.flatMap((failure) => {
    const guest = byId.get(failure.guestId);
    return guest ? [{ failure, guest }] : [];
  });
  if (!targets.length) {
    return { status: 409, error: 'Those guests are no longer on the list.' };
  }
  if (!input.setup.provider) return sendingOff;

  const origin = blast.includeLinks === false ? undefined : appOrigin()?.origin;
  if (blast.includeLinks !== false && !origin) {
    return { status: 503, error: 'Invitation links are unavailable until the site URL is configured.' };
  }
  let delivered = 0;
  let unknown = blast.unknown ?? 0;
  const stillFailed: EmailFailure[] = [];
  for (const { guest } of targets) {
    const link = origin ? await guestLink(origin, input.invitationId, guest.id) : undefined;
    try {
      await sendEmail(input.setup, guestUpdateEmail({
        to: (guest.email ?? '').trim(),
        subject: blast.subject,
        body: blast.body,
        link,
        replyTo: input.replyTo,
      }));
      delivered += 1;
    } catch (error) {
      if (emailSubmissionUncertain(error)) {
        unknown += 1;
        continue;
      }
      stillFailed.push({
        guestId: guest.id,
        name: guest.name,
        reason: error instanceof Error ? error.message.slice(0, 120) : 'failed',
      });
    }
  }

  const sent = blast.delivered + delivered;
  const { detail: _previous, ...rest } = blast;
  return {
    ...rest,
    sentAt: new Date().toISOString(),
    delivered: sent,
    failed: stillFailed.length,
    status: stillFailed.length || unknown ? (sent ? 'partial' : 'failed') : 'sent',
    ...(unknown ? { unknown } : {}),
    failures: stillFailed,
    ...(stillFailed.length || unknown
      ? { detail: [unknown ? `${unknown} submission(s) unconfirmed; check Resend before sending again.` : '',
        ...stillFailed.slice(0, 3).map((f) => `${f.name}: ${f.reason}`)].filter(Boolean).join(' · ') }
      : {}),
  };
}

/**
 * Sends a recorded row again, updating that row in place so a retried send does
 * not leave a duplicate in the history.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string; emailId: string }> }) {
  const { id, emailId } = await ctx.params;
  const user = await currentUserFromRequest(request);
  const invitation = await getInvitation(id);
  if (!user || !invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const blast = (invitation.emails ?? []).find((entry) => entry.id === emailId);
  if (!blast) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (blast.kind === 'co-host' && !isOwner(invitation, user)) {
    return NextResponse.json({ error: 'Only the owner can send co-host invitations.' }, { status: 403 });
  }

  // Same as the first send: a reply reaches the host, not the shared mailbox.
  const owner = invitation.ownerId ? await getUserById(invitation.ownerId) : null;
  const replyTo = owner && looksLikeEmail(owner.email) ? owner.email : undefined;

  const retried =
    blast.kind === 'co-host'
      ? await retryCoHost(blast, {
          invitationId: id,
          replyTo,
          ownerId: user.id,
          hostName: owner?.name ?? user.name,
          title: invitation.title.trim() || 'an invitation',
        })
      : await retryGuests(blast, {
          setup: emailSetup(),
          invitationId: id,
          guests: invitation.guests,
          replyTo,
        });

  if ('error' in retried) {
    return NextResponse.json({ error: retried.error }, { status: retried.status });
  }

  const updated = await mutateInvitation(id, (current) => {
    current.emails = (current.emails ?? []).map((entry) => (entry.id === emailId ? retried : entry));
  });

  return NextResponse.json({
    email: retried,
    emails: updated?.emails ?? [retried],
    notice:
      retried.unknown
        ? 'Some submissions could not be confirmed. Check Resend before sending again.'
        : retried.status === 'sent'
        ? `The email went to ${retried.kind === 'co-host' ? retried.recipient : `${retried.delivered} ${retried.delivered === 1 ? 'guest' : 'guests'}`}.`
        : retried.status === 'partial'
          ? 'Some guests still could not be reached.'
          : 'The email did not send.',
    emailDetail: retried.detail ?? null,
  });
}
