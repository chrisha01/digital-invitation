import { NextResponse } from 'next/server';
import { isOwner } from '@/lib/access';
import { currentUser } from '@/lib/auth';
import { newId } from '@/lib/defaults';
import { emailSetup, sendEmail } from '@/lib/email';
import { getInvitation, mutateInvitation } from '@/lib/store';
import type { EmailBlast } from '@/lib/types';

export const dynamic = 'force-dynamic';

const MAX_COLLABORATORS = 10;

async function ownerOnly(id: string) {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: 'Sign in first.' }, { status: 401 }) };
  const invitation = await getInvitation(id);
  if (!invitation) return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) };
  if (!isOwner(invitation, user)) {
    return { error: NextResponse.json({ error: 'Only the owner can do that.' }, { status: 403 }) };
  }
  return { user, invitation };
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const check = await ownerOnly(id);
  if (check.error) return check.error;

  const body = (await request.json().catch(() => null)) as { email?: string } | null;
  const email = (body?.email ?? '').trim().toLowerCase().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'That email does not look right.' }, { status: 400 });
  }
  if (email === check.user.email.toLowerCase()) {
    return NextResponse.json({ error: 'That is your own email.' }, { status: 400 });
  }

  const current = check.invitation.collaborators ?? [];
  if (current.some((entry) => entry.toLowerCase() === email)) {
    return NextResponse.json({ error: 'They already have access.' }, { status: 409 });
  }
  if (current.length >= MAX_COLLABORATORS) {
    return NextResponse.json({ error: 'That is enough co-hosts for one invitation.' }, { status: 400 });
  }

  const updated = await mutateInvitation(id, (invitation) => {
    invitation.collaborators = [...(invitation.collaborators ?? []), email];
  });

  // Access is granted either way; the email is a courtesy. Its attempt is
  // recorded on the invitation like any other send, so a provider refusal ends
  // up in the same history with the same detail.
  const origin = request.headers.get('origin') ?? new URL(request.url).origin;
  const title = check.invitation.title.trim() || 'an invitation';
  const subject = `You are co-hosting ${title}`;
  const intro = `${check.user.name} added you as a co-host of ${title} on Gatherly.`;
  const setup = emailSetup();
  const blast: EmailBlast = {
    id: newId('email'),
    kind: 'co-host',
    subject,
    body: intro,
    sentAt: new Date().toISOString(),
    recipients: 1,
    delivered: 0,
    failed: 0,
    status: 'not-configured',
  };

  if (!setup.provider) {
    blast.detail = 'Email is not switched on for this account yet.';
  } else {
    try {
      await sendEmail(setup, {
        to: email,
        subject,
        text: [
          intro,
          '',
          'You can open the guest list, replies and messages here:',
          `${origin}/app/i/${id}`,
          '',
          `Sign in with this address (${email}) to get in. If you were not expecting this, ignore this message.`,
        ].join('\n'),
      });
      blast.status = 'sent';
      blast.delivered = 1;
    } catch (error) {
      blast.status = 'failed';
      blast.failed = 1;
      blast.detail = error instanceof Error ? error.message.slice(0, 200) : 'Unknown error';
    }
  }

  const withNotice = await mutateInvitation(id, (invitation) => {
    invitation.emails = [...(invitation.emails ?? []), blast].slice(-30);
  });

  return NextResponse.json({
    collaborators: withNotice?.collaborators ?? updated?.collaborators ?? [],
    emails: withNotice?.emails ?? [blast],
    // The provider's own words, so the owner can act on a refusal instead of
    // digging through the sent history for it.
    emailDetail: blast.detail ?? null,
    notice:
      blast.status === 'sent'
        ? `An email went to ${email}.`
        : blast.status === 'not-configured'
          ? 'They have access. No email was sent because sending is not switched on.'
          : 'They have access, but the email did not send.',
    pending: true,
  });
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const check = await ownerOnly(id);
  if (check.error) return check.error;

  const email = (new URL(request.url).searchParams.get('email') ?? '').trim().toLowerCase();
  if (!email) return NextResponse.json({ error: 'Missing email.' }, { status: 400 });

  const updated = await mutateInvitation(id, (invitation) => {
    invitation.collaborators = (invitation.collaborators ?? []).filter(
      (entry) => entry.toLowerCase() !== email,
    );
  });

  return NextResponse.json({ collaborators: updated?.collaborators ?? [] });
}
