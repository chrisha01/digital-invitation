import { NextResponse } from 'next/server';
import { isOwner } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { authEmailOrigin } from '@/lib/auth-origin';
import { addCoHostGrant, removeCoHostGrant } from '@/lib/co-host-grants';
import { coHostNotice, sendCoHostNotice } from '@/lib/co-host-notice';
import { coHostAcceptLink } from '@/lib/co-host-token';
import { newId } from '@/lib/defaults';
import { getInvitation, mutateInvitation } from '@/lib/store';
import type { EmailBlast } from '@/lib/types';

export const dynamic = 'force-dynamic';

// Require one plain mailbox, not a provider address list or display name.
const PLAIN_MAILBOX = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

async function ownerOnly(id: string, request: Request) {
  const user = await currentUserFromRequest(request);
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
  const check = await ownerOnly(id, request);
  if (check.error) return check.error;

  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 200 || !PLAIN_MAILBOX.test(email)) {
    return NextResponse.json({ error: 'That email does not look right.' }, { status: 400 });
  }
  if (email === check.user.email.toLowerCase()) {
    return NextResponse.json({ error: 'That is your own email.' }, { status: 400 });
  }

  const origin = authEmailOrigin();
  if (!origin) {
    return NextResponse.json({ error: 'Co-host invitations are unavailable until the site URL is configured.' }, { status: 503 });
  }
  try {
    const added = await addCoHostGrant(id, check.user.id, email);
    if (!added) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if ('error' in added) {
      return added.error === 'duplicate'
        ? NextResponse.json({ error: 'That address already has a co-host invitation.' }, { status: 409 })
        : NextResponse.json({ error: 'That is enough co-hosts for one invitation.' }, { status: 400 });
    }

    const notice = coHostNotice({
      link: await coHostAcceptLink(origin, id, added.grant.nonce),
      email,
      hostName: check.user.name,
      hostEmail: check.user.email,
      title: check.invitation.title.trim() || 'an invitation',
    });
    const outcome = await sendCoHostNotice(notice);
    const blast: EmailBlast = {
      id: newId('email'),
      kind: 'co-host',
      recipient: email,
      subject: notice.subject,
      body: notice.intro,
      sentAt: new Date().toISOString(),
      recipients: 1,
      delivered: outcome.status === 'sent' ? 1 : 0,
      failed: outcome.status === 'failed' ? 1 : 0,
      status: outcome.status,
      ...(outcome.detail ? { detail: outcome.detail } : {}),
    };

    const withNotice = await mutateInvitation(id, (invitation) => {
      invitation.emails = [...(invitation.emails ?? []), blast].slice(-30);
    });

    return NextResponse.json({
      collaborators: withNotice?.collaborators ?? [],
      pendingCollaborators: withNotice?.pendingCollaborators ?? [],
      emails: withNotice?.emails ?? [blast],
      emailDetail: blast.detail ?? null,
      notice: blast.status === 'sent'
        ? `Invitation sent to ${email}. They will have access after accepting.`
        : 'The invitation is pending. Email delivery was not confirmed. They need the email link to accept.',
      pending: true,
    });
  } catch (error) {
    console.error('Error adding co-host grant:', error instanceof Error ? error.stack : error);
    return NextResponse.json(
      { error: 'Failed to add co-host. Please try again.', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const check = await ownerOnly(id, request);
  if (check.error) return check.error;

  const email = (new URL(request.url).searchParams.get('email') ?? '').trim().toLowerCase();
  if (!email) return NextResponse.json({ error: 'Missing email.' }, { status: 400 });

  try {
    const roster = await removeCoHostGrant(id, check.user.id, email);
    if (!roster) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(roster);
  } catch (error) {
    console.error('Error removing co-host grant:', error instanceof Error ? error.stack : error);
    return NextResponse.json(
      { error: 'Failed to remove co-host. Please try again.', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}