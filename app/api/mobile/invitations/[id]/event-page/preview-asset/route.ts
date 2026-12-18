import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { isEventBackgroundImage } from '@/lib/event-page';
import { eventPagesAllowed } from '@/lib/plan-caps';
import { getStoredImage } from '@/lib/storage';
import { getInvitation, isExpiredInvitationDraft, ownerPlan } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const unavailable = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'private, no-store' } });

/** Preview assets are restricted to the current draft and its authorized editors. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const slot = new URL(request.url).searchParams.get('slot') ?? '';
    if (!id || id.length > 160 || !/^(background|gallery-[A-Za-z0-9_-]{1,80})$/.test(slot)) return unavailable();
    const user = await mobileUserFromRequest(request);
    if (!user) return unavailable();
    const inv = await getInvitation(id);
    if (!inv || !canManage(inv, user) || await isExpiredInvitationDraft(id) ||
        !await eventPagesAllowed(await ownerPlan(inv.ownerId))) return unavailable();
    const draft = inv.eventPage?.draft;
    const image = slot === 'background'
      ? draft?.background === 'custom' ? draft.customBackground?.image : undefined
      : draft?.gallery?.find(item => 'gallery-' + item.id === slot)?.image;
    if (!isEventBackgroundImage(image)) return unavailable();
    const stored = await getStoredImage(image.slice('/api/images/'.length));
    if (!stored || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(stored.contentType)) return unavailable();
    return new Response(new Uint8Array(stored.bytes), { headers: {
      'content-type': stored.contentType, 'content-length': String(stored.bytes.byteLength),
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
    } });
  } catch { return unavailable(); }
}
