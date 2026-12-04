import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { currentUser } from '@/lib/auth';
import { cameraServiceOrigin, createCameraTicket } from '@/lib/camera-integration';
import { getInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const [user, invitation] = await Promise.all([currentUser(), getInvitation(id)]);
  if (!user || !invitation || !canManage(invitation, user)) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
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
