import { eventPagesAllowed } from '@/lib/plan-caps';
import { canManage } from '@/lib/access';
import { currentUserFromRequest, mobileUserFromRequest } from '@/lib/auth';
import { isEventBackgroundImage } from '@/lib/event-page';
import { isPublicEventPageSection } from '@/lib/event-page-access';
import { verifiedInvitationGuest } from '@/lib/private-guest-access';
import { getStoredImage } from '@/lib/storage';
import { getInvitation, isExpiredInvitationDraft, ownerPlan } from '@/lib/store';
import { moderationExcluded } from '@/lib/moderation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', {
  status: 404, headers: { 'cache-control': 'private, no-store' },
});

/** Serve only an explicitly published registry thumbnail or gallery image. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string; slot: string }> }) {
  const { id, slot } = await ctx.params;
  const match = /^(registry|gallery)-([A-Za-z0-9_-]{1,80})$/.exec(slot);
  if (!match) return notFound();
  const invitation = await getInvitation(id);
  const page = invitation?.eventPage?.published;
  const section = match[1];
  if (!invitation || !page || page.hiddenSections?.includes(section as 'registry' | 'gallery') ||
      await isExpiredInvitationDraft(id) || !eventPagesAllowed(await ownerPlan(invitation.ownerId))) return notFound();

  const image = section === 'registry'
    ? page.registry?.links.find(link => link.id === match[2])?.image
    : page.gallery?.find(item => item.id === match[2])?.image;
  if (!isEventBackgroundImage(image)) return notFound();
  const params = new URL(request.url).searchParams;
  const guest = await verifiedInvitationGuest(invitation, params.get('g'), params.get('t'));
  const user = guest ? null : await mobileUserFromRequest(request) ?? await currentUserFromRequest(request);
  const viewer = guest ? 'guest:' + guest.id : user ? 'user:' + user.id : undefined;
  const subject = invitation.ownerId ? 'user:' + invitation.ownerId : undefined;
  const host = canManage(invitation, user);
  if (!host && (await moderationExcluded('event', id, [{ id, subject }], viewer)).has(id)) return notFound();
  if (section === 'gallery') {
    const excluded = await moderationExcluded('photo', id, [
      { id: match[2], subject },
    ], viewer);
    if (excluded.has(match[2])) return notFound();
  }
  if (page.visibility !== 'public' || !isPublicEventPageSection(page, section as 'registry' | 'gallery')) {
    if (!guest && !canManage(invitation, user)) return notFound();
  }

  const stored = await getStoredImage(image.slice('/api/images/'.length));
  if (!stored || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(stored.contentType)) {
    return notFound();
  }
  return new Response(new Uint8Array(stored.bytes), {
    headers: {
      'content-type': stored.contentType, 'content-length': String(stored.bytes.byteLength),
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
    },
  });
}
