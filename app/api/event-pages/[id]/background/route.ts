import { eventPagesAllowed } from '@/lib/plan-caps';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { isEventBackgroundImage } from '@/lib/event-page';
import { verifiedInvitationGuest } from '@/lib/private-guest-access';
import { getStoredImage } from '@/lib/storage';
import { getInvitation, isExpiredInvitationDraft, ownerPlan } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', {
  status: 404, headers: { 'cache-control': 'private, no-store' },
});

/** Serve only the published Event Page background, under the page's own access rules. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const invitation = await getInvitation(id);
  const page = invitation?.eventPage?.published;
  if (!invitation || !page || await isExpiredInvitationDraft(id) ||
      !eventPagesAllowed(await ownerPlan(invitation.ownerId)) || page.background !== 'custom') return notFound();
  const image = page.customBackground?.image;
  if (!isEventBackgroundImage(image)) return notFound();

  if (page.visibility !== 'public') {
    const params = new URL(request.url).searchParams;
    const guest = await verifiedInvitationGuest(invitation, params.get('g'), params.get('t'));
    const user = guest ? null : await currentUserFromRequest(request);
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
