import { NextResponse, type NextRequest } from 'next/server';
import { currentUserFromRequest, readSession, SESSION_COOKIE } from '@/lib/auth';
import { buildInvitation } from '@/lib/defaults';
import { DESIGNS } from '@/lib/designs';
import {
  designAllowed,
  designsOnPlan,
  PLAN_LABELS,
  planCap,
  planKey,
} from '@/lib/plan-caps';
import { myInvitations } from '@/lib/my-invitations';
import { putInvitationWithinCap } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const user = await currentUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  // Everything this person may manage, each row saying whether they own it.
  return NextResponse.json({ invitations: await myInvitations(user.id) });
}

export async function POST(request: NextRequest) {
  const user = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const plan = planKey(user.plan);

  const body = (await request.json().catch(() => null)) as { design?: string } | null;
  const invitation = buildInvitation(body?.design);
  invitation.ownerId = user.id;

  // The design limit is a position in the catalogue, read through the same rule
  // the editor and the design gallery use. Counting designs already started
  // would be a second idea of the limit: it never matched the grid's lock, and
  // with one invitation per free account it could never be reached.
  const designIndex = DESIGNS.findIndex((design) => design.slug === invitation.designSlug);
  if (!designAllowed(plan, designIndex)) {
    return NextResponse.json(
      {
        error: `The ${PLAN_LABELS[plan]} plan opens ${designsOnPlan(plan)} designs. ` +
          'Choose one of those, or ask for a larger plan.',
        plan,
        reason: 'designs',
        cap: designsOnPlan(plan),
      },
      { status: 403 },
    );
  }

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
