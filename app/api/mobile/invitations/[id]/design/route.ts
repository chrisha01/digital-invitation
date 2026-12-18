import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { DESIGNS, defaultEnvelope, resolveEnvelope } from '@/lib/designs';
import { applyMobileDesign, mobileDesignRevision, mobileInvitationDesign } from '@/lib/mobile-design';
import { applyMobileDesignSettings, InvalidMobileDesignSettings, readMobileDesignBody } from '@/lib/mobile-design-settings';
import { mobileInvitationSummary } from '@/lib/mobile-invitation';
import { discardImages } from '@/lib/images';
import { getInvitation, mutateInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'cache-control': 'private, no-store' };
type Context = { params: Promise<{ id: string }> };
class InvitationNotFound extends Error {}
class DesignConflict extends Error {}

export async function GET(request: Request, context: Context) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const { id } = await context.params;
    const invitation = await getInvitation(id);
    if (!invitation || !canManage(invitation, user)) {
      return NextResponse.json({ error: 'Invitation not found.' }, { status: 404, headers });
    }
    return NextResponse.json({
      design: mobileInvitationDesign(invitation),
      invitation: mobileInvitationSummary(invitation, user),
    }, { headers });
  } catch {
    return NextResponse.json({ error: 'The design is temporarily unavailable.' }, { status: 503, headers });
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const body = await readMobileDesignBody(request);
    const input = body && typeof body === 'object' && !Array.isArray(body)
      ? body as Record<string, unknown> : null;
    const slug = input?.designSlug;
    const design = typeof slug === 'string' ? DESIGNS.find((item) => item.slug === slug) : undefined;
    if (!design) return NextResponse.json({ error: 'Choose an available design.' }, { status: 400, headers });
    if (!input) return NextResponse.json({ error: 'Invalid design settings.' }, { status: 400, headers });
    const { revision, ...settings } = input;
    if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) {
      return NextResponse.json({ error: 'Reload the design before saving.' }, { status: 400, headers });
    }
    const { id } = await context.params;
    let removedBackdrop: string | null = null;
    const invitation = await mutateInvitation(id, (current) => {
      if (!canManage(current, user)) throw new InvitationNotFound();
      if (mobileDesignRevision(current) !== revision) throw new DesignConflict();
      const previousBackdrop = current.backdrop?.image;
      applyMobileDesign(current, design);
      if (input.envelope !== undefined) {
        current.envelope = resolveEnvelope(current.envelope ?? defaultEnvelope(design), current.designSlug);
      }
      applyMobileDesignSettings(current, settings);
      if (previousBackdrop && !current.backdrop?.image) removedBackdrop = previousBackdrop;
    });
    if (!invitation) throw new InvitationNotFound();
    if (removedBackdrop) await discardImages([removedBackdrop]);
    return NextResponse.json({
      design: mobileInvitationDesign(invitation),
      invitation: mobileInvitationSummary(invitation, user),
    }, { headers });
  } catch (error) {
    if (error instanceof InvitationNotFound) {
      return NextResponse.json({ error: 'Invitation not found.' }, { status: 404, headers });
    }
    if (error instanceof DesignConflict) {
      return NextResponse.json({ error: 'This design changed elsewhere. Reload it before saving.' }, { status: 409, headers });
    }
    if (error instanceof InvalidMobileDesignSettings) {
      return NextResponse.json({ error: error.message }, { status: 400, headers });
    }
    return NextResponse.json({ error: 'Could not save the design right now.' }, { status: 503, headers });
  }
}
