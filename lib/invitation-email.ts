import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import { canManage } from '@/lib/access';
import { getUserById, type SessionUser } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { emailRecipients, emailSetup, emailSubmissionUncertain, looksLikeEmail, sendEmail } from '@/lib/email';
import { guestUpdateEmail } from '@/lib/email-templates';
import { guestLink } from '@/lib/guest-token';
import { getInvitation, mutateInvitation } from '@/lib/store';
import type { EmailBlast, EmailFailure, TextAudience } from '@/lib/types';
import { hasContentRules } from '@/lib/content-rules';

const AUDIENCES: TextAudience[] = ['attending', 'pending', 'all'];

export async function sendInvitationEmail(request: Request, id: string, user: SessionUser | null) {
  const payload = (await request.json().catch(() => null)) as
    | { subject?: string; body?: string; audience?: string; includeLink?: boolean }
    | null;

  const subject = (payload?.subject ?? '').trim().slice(0, 140);
  const body = (payload?.body ?? '').trim().slice(0, 4000);
  const audience = AUDIENCES.includes(payload?.audience as TextAudience)
    ? (payload?.audience as TextAudience)
    : 'attending';
  const includeLink = payload?.includeLink !== false;

  if (!subject) return NextResponse.json({ error: 'Give the email a subject.' }, { status: 400 });
  if (!body) return NextResponse.json({ error: 'Write the message first.' }, { status: 400 });

  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (!user || !await hasContentRules('user:' + user.id)) {
    return NextResponse.json({ error: 'Accept the content rules before sending messages.', code: 'CONTENT_RULES_REQUIRED' }, { status: 403 });
  }

  const recipients = emailRecipients(invitation.guests, audience);
  if (!recipients.length) {
    return NextResponse.json(
      { error: 'Nobody in that group has an email address.' },
      { status: 400 },
    );
  }

  const origin = includeLink ? appOrigin()?.origin : undefined;
  if (includeLink && !origin) {
    return NextResponse.json({ error: 'Invitation links are unavailable until the site URL is configured.' }, { status: 503 });
  }

  // A guest replying should reach the host, not the shared sending mailbox —
  // and the owner, even when a co-host pressed send.
  const owner = invitation.ownerId ? await getUserById(invitation.ownerId) : null;
  const replyTo = owner && looksLikeEmail(owner.email) ? owner.email : undefined;

  const setup = emailSetup();
  const record = (blast: EmailBlast) =>
    mutateInvitation(id, (current) => {
      current.emails = [...(current.emails ?? []), blast].slice(-30);
    });

  if (!setup.provider) {
    // Nothing leaves the app until a provider is connected; the attempt is logged.
    const blast: EmailBlast = {
      id: newId('email'),
      subject,
      body,
      audience,
      sentAt: new Date().toISOString(),
      recipients: recipients.length,
      delivered: 0,
      failed: 0,
      status: 'not-configured',
      detail: 'Email is not switched on for this account yet.',
      includeLinks: includeLink,
    };
    const updated = await record(blast);
    return NextResponse.json(
      {
        error: 'Sending is off until an email provider is connected.',
        recipients: recipients.length,
        emails: updated?.emails ?? [blast],
      },
      { status: 501 },
    );
  }

  let delivered = 0;
  let unknown = 0;
  // Which guests failed, not just how many: that list is what a retry sends to.
  const failures: EmailFailure[] = [];
  for (const guest of recipients) {
    const link = origin ? await guestLink(origin, id, guest.id) : undefined;
    try {
      await sendEmail(setup, guestUpdateEmail({ to: guest.email.trim(), subject, body, link, replyTo }));
      delivered += 1;
    } catch (error) {
      if (emailSubmissionUncertain(error)) {
        unknown += 1;
        continue;
      }
      failures.push({
        guestId: guest.id,
        name: guest.name,
        reason: error instanceof Error ? error.message.slice(0, 120) : 'Unknown error',
      });
    }
  }

  const blast: EmailBlast = {
    id: newId('email'),
    subject,
    body,
    audience,
    sentAt: new Date().toISOString(),
    recipients: recipients.length,
    delivered,
    failed: failures.length,
    status: delivered === recipients.length ? 'sent' : delivered ? 'partial' : 'failed',
    includeLinks: includeLink,
    ...(unknown ? { unknown } : {}),
    ...(failures.length || unknown
      ? {
          detail: [unknown ? `${unknown} submission(s) unconfirmed; check Resend before sending again.` : '',
            ...failures.slice(0, 3).map((f) => `${f.name}: ${f.reason}`)].filter(Boolean).join(' · '),
          failures: failures.slice(0, 50),
        }
      : {}),
  };

  const updated = await record(blast);

  return NextResponse.json({
    blast,
    sent: delivered,
    unknown,
    failed: failures.length,
    recipients: recipients.length,
    failures: failures.slice(0, 5).map((f) => ({ guest: f.name, reason: f.reason })),
    emails: updated?.emails ?? [blast],
  });
}
