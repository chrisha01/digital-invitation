import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { verifiedInvitationGuest } from '@/lib/private-guest-access';
import { getInvitation, getInvitationImage, isExpiredInvitationDraft } from '@/lib/store';
import { hasDraftAccess } from '@/lib/draft-access';

export const dynamic = 'force-dynamic';

const SLOTS = ['photo', 'portrait', 'backdrop', 'registry'] as const;
type Slot = (typeof SLOTS)[number] | `gift-${string}`;

/**
 * Streams a picture that lives inline in the invitation document.
 *
 * Servers with object storage keep image URLs, and those never come here. This
 * exists for the fallback case, where the editor inlines a data URL: the guest
 * page then references this route instead of carrying the base64 itself, which
 * halves the page and makes repeat visits free. The `v` in the URL is the
 * invitation's last save, so the response can be cached for good.
 *
 * Only the slot itself is read out of the row — see getInvitationImage — since a
 * guest list grows every time somebody replies and the document also holds the
 * photo we are already serving.
 */

export async function GET(
  request: Request,
  ctx: { params: Promise<{ id: string; slot: string }> },
) {
  const { id, slot } = await ctx.params;
  if (!SLOTS.includes(slot as (typeof SLOTS)[number]) && !/^gift-[A-Za-z0-9_-]{1,80}$/.test(slot)) {
    return new Response('Not found', { status: 404 });
  }

  const invitation = await getInvitation(id);
  if (!invitation || await isExpiredInvitationDraft(id)) return new Response('Not found', { status: 404 });
  const privateEvent = invitation.settings.visibility === 'private';
  if (privateEvent) {
    const url = new URL(request.url);
    const guest = await verifiedInvitationGuest(
      invitation,
      url.searchParams.get('g'),
      url.searchParams.get('t'),
    );
    const user = guest ? null : await currentUserFromRequest(request);
    const draftOwner = !guest && !canManage(invitation, user) && await hasDraftAccess(request, id);
    if (!guest && !canManage(invitation, user) && !draftOwner) return new Response('Not found', { status: 404 });
  }

  const value = await getInvitationImage(id, slot as Slot);
  const parsed = value ? /^data:([^;,]+)(;base64)?,([\s\S]*)$/.exec(value) : null;
  if (!parsed) return new Response('Not found', { status: 404 });

  const [, contentType, base64, payload] = parsed;
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(contentType)) {
    return new Response('Not found', { status: 404 });
  }
  const bytes = base64
    ? Buffer.from(payload, 'base64')
    : Buffer.from(decodeURIComponent(payload), 'utf8');
  if (bytes.byteLength > 3_500_000) return new Response('Not found', { status: 404 });

  return new Response(new Uint8Array(bytes), {
    headers: {
      'content-type': contentType,
      'content-length': String(bytes.byteLength),
      // The URL carries the invitation's updatedAt, so this version never changes.
      'cache-control': privateEvent ? 'private, no-store' : 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
