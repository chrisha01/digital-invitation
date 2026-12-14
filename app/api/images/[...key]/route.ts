import { getStoredImage } from '@/lib/storage';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { verifiedInvitationGuest } from '@/lib/private-guest-access';
import { getInvitation, isExpiredInvitationDraft } from '@/lib/store';
import { getPool } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

/** Serves invitation artwork from the private object bucket. */
export async function GET(
  request: Request,
  ctx: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await ctx.params;
  const key = segments.join('/');
  if (
    key.length > 512 ||
    !/^invitations\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9-]+\.(jpg|png|webp|gif|avif)$/i.test(key)
  ) {
    return new Response('Not found', { status: 404 });
  }

  const requestUrl = new URL(request.url);
  const invitationId = requestUrl.searchParams.get('i');
  let privateEvent = false;
  if (invitationId) {
    if (await isExpiredInvitationDraft(invitationId)) return new Response('Not found', { status: 404 });
    const invitation = await getInvitation(invitationId);
    if (!invitation) return new Response('Not found', { status: 404 });
    // Image keys are account-scoped. Confirm that this specific invitation
    // actually references the requested object before accepting its proof.
    const keySuffix = `/${key}`;
    const referencesImage = [
      invitation.card.photo,
      invitation.card.portrait,
      invitation.backdrop?.image,
      invitation.event.guestInfo?.registryImage,
    ].some((url) => typeof url === 'string' && url.includes(keySuffix));
    if (!referencesImage) return new Response('Not found', { status: 404 });
    if (invitation.settings.visibility === 'private') {
      privateEvent = true;
      const guest = await verifiedInvitationGuest(
        invitation,
        requestUrl.searchParams.get('g'),
        requestUrl.searchParams.get('t'),
      );
      const user = guest ? null : await currentUserFromRequest(request);
      if (!guest && !canManage(invitation, user)) return new Response('Not found', { status: 404 });
    }
  } else {
    // Legacy links without an invitation id must not outlive an expired
    // anonymous draft that referenced the same object.
    const expiredReference = await getPool().query(
      `select 1 from invitations i
        join invitation_draft_claims c on c.invitation_id = i.id
       where i.owner_id is null and c.expires_at <= now()
         and (
           i.document #>> '{card,photo}' like '%' || $1
           or i.document #>> '{card,portrait}' like '%' || $1
           or i.document #>> '{backdrop,image}' like '%' || $1
           or i.document #>> '{event,guestInfo,registryImage}' like '%' || $1
         )
       limit 1`,
      [`/${key}`],
    );
    if (expiredReference.rows.length) return new Response('Not found', { status: 404 });

    // Old image links have no invitation id. If the object is now attached to
    // any private invitation, fail closed instead of serving it as a public
    // immutable asset.
    const { rows } = await getPool().query<{ id: string }>(
      `select id from invitations
        where document->'settings'->>'visibility' = 'private'
          and (
            document #>> '{card,photo}' like '%' || $1
            or document #>> '{card,portrait}' like '%' || $1
            or document #>> '{backdrop,image}' like '%' || $1
            or document #>> '{event,guestInfo,registryImage}' like '%' || $1
          )
        limit 20`,
      [`/${key}`],
    );
    if (rows[0]?.id) {
      const user = await currentUserFromRequest(request);
      const ownedInvitations = await Promise.all(rows.map(({ id }) => getInvitation(id)));
      const canManageOne = ownedInvitations.some((invitation) => invitation && canManage(invitation, user));
      if (!canManageOne) return new Response('Not found', { status: 404 });
      privateEvent = true;
    }
  }

  try {
    const image = await getStoredImage(key);
    if (!image || !IMAGE_TYPES.has(image.contentType)) {
      return new Response('Not found', { status: 404 });
    }
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        'content-type': image.contentType,
        'content-length': String(image.bytes.byteLength),
        'cache-control': privateEvent ? 'private, no-store' : 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('could not read invitation image', error);
    return new Response('Image unavailable', { status: 502 });
  }
}
