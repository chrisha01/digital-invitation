import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { PLAN_LABELS, seatingAllowed } from '@/lib/plan-caps';
import { cleanSeating, dropUnknownChairs } from '@/lib/seating';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(request);
  const { id } = await ctx.params;
  const owned = user ? await getInvitation(id) : null;
  if (!owned || !canManage(owned, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  // Seating is a Letter-and-up feature; the page and the links go by the same rule.
  const plan = await ownerPlan(owned.ownerId);
  if (!seatingAllowed(plan)) {
    return NextResponse.json(
      { error: `The ${PLAN_LABELS[plan]} plan does not include the seating plan.`, reason: 'seating' },
      { status: 403 },
    );
  }
  const body: unknown = await request.json().catch(() => null);
  const seating = cleanSeating(body);
  if (!seating) return NextResponse.json({ error: 'Invalid seating plan' }, { status: 400 });

  const updated = await mutateInvitation(id, (invitation) => {
    // A chair only holds someone still on the list, as it is now rather than
    // as the browser saw it.
    invitation.seating = {
      ...dropUnknownChairs(seating, invitation.guests),
      updatedAt: new Date().toISOString(),
    };
  });
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ seating: updated.seating });
}
