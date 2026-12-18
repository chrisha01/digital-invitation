import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import { applyMobileFields, mobileInvitationSummary, parseMobileFields, readMobileInvitationBody } from '@/lib/mobile-invitation';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const { id } = await context.params;
    const inv = await getInvitation(id);
    if (!inv || !canManage(inv, user)) {
      return NextResponse.json({ error: 'Invitation not found.' }, { status: 404, headers });
    }
    return NextResponse.json({ invitation: { ...mobileInvitationSummary(inv, user), plan: await ownerPlan(inv.ownerId) } }, { headers });
  } catch {
    return NextResponse.json({ error: 'Invitation is temporarily unavailable.' }, { status: 503, headers });
  }
}

class InvitationNotFound extends Error {}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const parsed = parseMobileFields(await readMobileInvitationBody(request), false);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400, headers });
    const { id } = await context.params;
    const inv = await mutateInvitation(id, (current) => {
      // Recheck the live grant inside the locked mutation, including revocations.
      if (!canManage(current, user)) throw new InvitationNotFound();
      applyMobileFields(current, parsed.value);
    });
    if (!inv) return NextResponse.json({ error: 'Invitation not found.' }, { status: 404, headers });
    return NextResponse.json({ invitation: mobileInvitationSummary(inv, user) }, { headers });
  } catch (error) {
    if (error instanceof InvitationNotFound) {
      return NextResponse.json({ error: 'Invitation not found.' }, { status: 404, headers });
    }
    return NextResponse.json({ error: 'Could not save the invitation right now.' }, { status: 503, headers });
  }
}
