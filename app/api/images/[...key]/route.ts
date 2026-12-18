import { getStoredImage, objectKey } from '@/lib/storage';
import { imageUrls } from '@/lib/images';
import { canManage } from '@/lib/access';
import { eventEditorUserFromRequest as currentUserFromRequest } from '@/lib/event-page-editor-auth';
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
    const referencesImage = [
      invitation.card.photo,
      invitation.card.portrait,
      invitation.backdrop?.image,
      invitation.event.guestInfo?.registryImage,
      ...(invitation.event.guestInfo?.gifts?.map(gift => gift.image) ?? []),
    ].some((url) => typeof url === 'string' && objectKey(url) === key);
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
           or i.document #> '{event,guestInfo,gifts}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
           or i.document #>> '{eventPage,draft,customBackground,image}' like '%' || $1
           or i.document #>> '{eventPage,published,customBackground,image}' like '%' || $1
           or i.document #> '{eventPage,draft,registry,links}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
           or i.document #> '{eventPage,published,registry,links}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
           or i.document #> '{eventPage,draft,gallery}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
           or i.document #> '{eventPage,published,gallery}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
           or exists (
             select 1 from jsonb_array_elements(
               case when jsonb_typeof(i.document #> '{eventPage,retainedImages}') = 'array'
                 then i.document #> '{eventPage,retainedImages}' else '[]'::jsonb end) item
             where item->>'url' = '/api/images' || $1::text
           )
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
        where (
            document #>> '{card,photo}' like '%' || $1
            or document #>> '{card,portrait}' like '%' || $1
            or document #>> '{backdrop,image}' like '%' || $1
            or document #>> '{event,guestInfo,registryImage}' like '%' || $1
            or document #> '{event,guestInfo,gifts}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
            or document #>> '{eventPage,draft,customBackground,image}' like '%' || $1
            or document #>> '{eventPage,published,customBackground,image}' like '%' || $1
            or document #> '{eventPage,draft,registry,links}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
            or document #> '{eventPage,published,registry,links}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
            or document #> '{eventPage,draft,gallery}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
            or document #> '{eventPage,published,gallery}' @> jsonb_build_array(jsonb_build_object('image', '/api/images' || $1::text))
            or exists (
              select 1 from jsonb_array_elements(
                case when jsonb_typeof(document #> '{eventPage,retainedImages}') = 'array'
                  then document #> '{eventPage,retainedImages}' else '[]'::jsonb end) item
              where item->>'url' = '/api/images' || $1::text
            )
          )
        limit 20`,
      [`/${key}`],
    );
    const user = await currentUserFromRequest(request);
    if (rows[0]?.id) {
      const ownedInvitations = await Promise.all(rows.map(({ id }) => getInvitation(id)));
    const canManageOne = ownedInvitations.some((invitation) => invitation && canManage(invitation, user) &&
      imageUrls(invitation).some(url => objectKey(url) === key));
      if (!canManageOne) return new Response('Not found', { status: 404 });
    } else if (!user || key.split('/')[1] !== user.id) return new Response('Not found', { status: 404 });
    // Raw upload URLs are for the editor. Never cache them as public assets.
    privateEvent = true;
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
