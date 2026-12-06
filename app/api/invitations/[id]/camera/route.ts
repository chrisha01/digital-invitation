import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { cameraServiceOrigin, createCameraTicket } from '@/lib/camera-integration';
import { getInvitation, ownerPlan } from '@/lib/store';
import { momentsAllowed } from '@/lib/plan-caps';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(request);
  const { id } = await ctx.params;
  const invitation = await getInvitation(id);
  if (!user || !invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (!momentsAllowed(await ownerPlan(invitation.ownerId))) {
    return NextResponse.json(
      { error: 'Gatherly Moments is included with the Suite plan.' },
      { status: 403, headers: { 'cache-control': 'no-store' } },
    );
  }

  try {
    const target = new URL('/handoff', cameraServiceOrigin());
    target.searchParams.set('ticket', createCameraTicket(invitation));
    return NextResponse.redirect(target, {
      status: 303,
      headers: {
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Camera integration is not configured.';
    console.error('camera handoff unavailable:', message);
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
