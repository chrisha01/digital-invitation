import { NextResponse } from 'next/server';
import { canManage, isOwner } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { authEmailOrigin } from '@/lib/auth-origin';
import { addCoHostGrant, removeCoHostGrant } from '@/lib/co-host-grants';
import { coHostNotice, sendCoHostNotice } from '@/lib/co-host-notice';
import { coHostAcceptLink } from '@/lib/co-host-token';
import { newId } from '@/lib/defaults';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { rateLimit, tooManyRequests } from '@/lib/rate-limit';
import { getInvitation, mutateInvitation } from '@/lib/store';
import type { EmailBlast, Invitation } from '@/lib/types';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const mailbox = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const respond = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store' },
});
function roster(inv: Invitation, owner: boolean) {
  return { owner, collaborators: inv.collaborators ?? [], pendingCollaborators: inv.pendingCollaborators ?? [] };
}

async function access(request: Request, context: Context, ownerOnly: boolean) {
  const user = await mobileUserFromRequest(request);
  if (!user) return { error: respond({ error: 'Sign in again to continue.' }, 401) };
  const { id } = await context.params;
  const inv = await getInvitation(id);
  if (!inv || !canManage(inv, user)) return { error: respond({ error: 'Invitation not found.' }, 404) };
  if (ownerOnly && !isOwner(inv, user)) return { error: respond({ error: 'Only the owner can change access.' }, 403) };
  return { id, user, inv };
}

export async function GET(request: Request, context: Context) {
  try {
    const check = await access(request, context, false);
    if (check.error) return check.error;
    return respond(roster(check.inv, isOwner(check.inv, check.user)));
  } catch { return respond({ error: 'Could not load co-host access.' }, 503); }
}

export async function POST(request: Request, context: Context) {
  try {
    const check = await access(request, context, true);
    if (check.error) return check.error;
    const limit = (await rateLimit('mobile-cohost:' + check.user.id, 20, 60 * 60 * 1000));
    if (!limit.ok) return respond(tooManyRequests(limit.retryAfterSeconds), 429);
    const body = await readMobileInvitationBody(request);
    const email = body && typeof body === 'object' && 'email' in body && typeof body.email === 'string'
      ? body.email.trim().toLowerCase() : '';
    if (email.length > 200 || !mailbox.test(email)) return respond({ error: 'Enter a valid email address.' }, 400);
    if (email === check.user.email.toLowerCase()) return respond({ error: 'That is your own email.' }, 400);
    const origin = authEmailOrigin();
    if (!origin) return respond({ error: 'Co-host invitations are temporarily unavailable.' }, 503);
    const added = await addCoHostGrant(check.id, check.user.id, email);
    if (!added) return respond({ error: 'Invitation not found.' }, 404);
    if ('error' in added) return respond({ error: added.error === 'duplicate'
      ? 'That address already has a co-host invitation.' : 'This invitation has reached its co-host limit.' },
    added.error === 'duplicate' ? 409 : 400);
    const notice = coHostNotice({ link: await coHostAcceptLink(origin, check.id, added.grant.nonce), email,
      hostName: check.user.name, hostEmail: check.user.email, title: check.inv.title.trim() || 'an invitation' });
    const outcome = await sendCoHostNotice(notice);
    const blast: EmailBlast = { id: newId('email'), kind: 'co-host', recipient: email, subject: notice.subject,
      body: notice.intro, sentAt: new Date().toISOString(), recipients: 1,
      delivered: outcome.status === 'sent' ? 1 : 0, failed: outcome.status === 'failed' ? 1 : 0,
      status: outcome.status, ...(outcome.detail ? { detail: outcome.detail } : {}) };
    const updated = await mutateInvitation(check.id, inv => { inv.emails = [...(inv.emails ?? []), blast].slice(-30); });
    if (!updated) return respond({ error: 'Invitation not found.' }, 404);
    return respond({ ...roster(updated, true), notice: outcome.status === 'sent'
      ? 'Invitation sent. Access starts after they accept.'
      : 'The invitation is pending, but email delivery was not confirmed. Remove it and invite again to retry.' });
  } catch { return respond({ error: 'Could not invite the co-host. Refresh the list before retrying.' }, 503); }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const check = await access(request, context, true);
    if (check.error) return check.error;
    const email = (new URL(request.url).searchParams.get('email') ?? '').trim().toLowerCase();
    if (email.length > 200 || !mailbox.test(email)) return respond({ error: 'Enter a valid email address.' }, 400);
    const result = await removeCoHostGrant(check.id, check.user.id, email);
    if (!result) return respond({ error: 'Invitation not found.' }, 404);
    return respond({ owner: true, ...result });
  } catch { return respond({ error: 'Could not remove the co-host.' }, 503); }
}
