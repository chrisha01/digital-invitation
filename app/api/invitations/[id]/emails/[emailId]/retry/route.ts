import { NextResponse } from 'next/server';
import { canManage, isCollaborator } from '@/lib/access';
import { currentUser, getUserById } from '@/lib/auth';
import { coHostNoticeText, sendCoHostNotice } from '@/lib/co-host-notice';
import { emailSetup } from '@/lib/email';
import { getInvitation, mutateInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';

/**
 * Sends a recorded co-host notice again, updating that row in place so a
 * retried send does not leave a duplicate in the history.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string; emailId: string }> }) {
  const { id, emailId } = await ctx.params;
  const user = await currentUser();
  const invitation = await getInvitation(id);
  if (!invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const blast = (invitation.emails ?? []).find((entry) => entry.id === emailId);
  if (!blast) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (blast.kind !== 'co-host') {
    return NextResponse.json(
      { error: 'Only a co-host notice can be retried from here.' },
      { status: 400 },
    );
  }

  const recipient = blast.recipient;
  if (!recipient) {
    return NextResponse.json(
      { error: 'That notice was recorded before retries existed. Remove and re-add the co-host to send it again.' },
      { status: 409 },
    );
  }
  if (!isCollaborator(invitation, recipient)) {
    return NextResponse.json({ error: 'They no longer have access.' }, { status: 409 });
  }
  if (!emailSetup().provider) {
    return NextResponse.json(
      { error: 'Sending is off until an email provider is connected.' },
      { status: 501 },
    );
  }

  const origin = request.headers.get('origin') ?? new URL(request.url).origin;
  // Same as the first send: a reply reaches the host, not the shared mailbox.
  const owner = invitation.ownerId ? await getUserById(invitation.ownerId) : null;
  const text = coHostNoticeText({ intro: blast.body, origin, invitationId: id, email: recipient });
  const outcome = await sendCoHostNotice({
    recipient,
    replyTo: owner?.email,
    subject: blast.subject,
    intro: blast.body,
    text,
  });

  // A successful retry replaces the old reason rather than leaving it behind.
  const { detail: _previous, ...rest } = blast;
  const retried = {
    ...rest,
    sentAt: new Date().toISOString(),
    status: outcome.status,
    delivered: outcome.status === 'sent' ? 1 : 0,
    failed: outcome.status === 'failed' ? 1 : 0,
    ...(outcome.detail ? { detail: outcome.detail } : {}),
  };

  const updated = await mutateInvitation(id, (current) => {
    current.emails = (current.emails ?? []).map((entry) => (entry.id === emailId ? retried : entry));
  });

  return NextResponse.json({
    email: retried,
    emails: updated?.emails ?? [retried],
    notice:
      outcome.status === 'sent'
        ? `An email went to ${recipient}.`
        : 'The email did not send.',
    emailDetail: outcome.detail ?? null,
  });
}
