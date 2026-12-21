import { NextResponse } from 'next/server';
import { mobileUserFromRequest } from '@/lib/auth';
import { myInvitations } from '@/lib/my-invitations';
import { buildInvitation } from '@/lib/defaults';
import { getAccountSettings } from '@/lib/account-settings';
import { applyMobileFields, mobileInvitationSummary, parseMobileFields, readMobileInvitationBody } from '@/lib/mobile-invitation';
import { PLAN_LABELS, planCap, planKey } from '@/lib/plan-caps';
import { putInvitationWithinCap } from '@/lib/store';
import { rateLimit, tooManyRequests } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };

export async function GET(request: Request) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const invitations = (await myInvitations(user.id)).map(({ id, title, startsAt, location, role, designSlug, ownerName,
      updatedAt, guestCount, repliedCount, yesCount, checkedIn }) =>
      ({ id, title, startsAt: startsAt || null, location, role, designSlug, ownerName,
        updatedAt, guestCount, repliedCount, yesCount, checkedIn }));
    return NextResponse.json({ invitations }, { headers });
  } catch {
    return NextResponse.json({ error: 'Invitations are temporarily unavailable.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const limit = (await rateLimit('mobile-invitation-create:' + user.id, 30, 60 * 60 * 1000));
    if (!limit.ok) return NextResponse.json(tooManyRequests(limit.retryAfterSeconds), {
      status: 429, headers: { ...headers, 'retry-after': String(limit.retryAfterSeconds) },
    });
    const parsed = parseMobileFields(await readMobileInvitationBody(request), true);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers });
    const invitation = buildInvitation(parsed.value.design);
    invitation.ownerId = user.id;
    if (!parsed.value.timeZone) {
      parsed.value.timeZone = (await getAccountSettings(user.id))?.timeZone || 'UTC';
    }
    applyMobileFields(invitation, parsed.value, true);
    const plan = planKey(user.plan);
    const cap = planCap(plan);
    if (!await putInvitationWithinCap(invitation, cap)) {
      return NextResponse.json({
        error: `The ${PLAN_LABELS[plan]} plan holds ${cap} ${cap === 1 ? 'invitation' : 'invitations'}. Delete one to start another or upgrade your plan.`,
        plan, cap,
      }, { status: 403, headers });
    }
    return NextResponse.json({ invitation: mobileInvitationSummary(invitation, user) }, { status: 201, headers });
  } catch {
    return NextResponse.json({ error: 'Could not create the invitation right now.' }, { status: 503, headers });
  }
}
