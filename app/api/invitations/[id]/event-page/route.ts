import { eventPagesAllowed } from '@/lib/plan-caps';
import { NextResponse } from 'next/server';
import { canManage, isOwner } from '@/lib/access';
import { eventEditorUserFromRequest as currentUserFromRequest } from '@/lib/event-page-editor-auth';
import { eventPageAssetImages, initialEventPage, parseEventPage, type EventPageState } from '@/lib/event-page';
import { discardImages, imageUrls, retainedEventPageImages } from '@/lib/images';
import { isLegacyPublicImageUrl } from '@/lib/storage';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import { failsModerationFilter } from '@/lib/moderation';
import { hasContentRules } from '@/lib/content-rules';

export const dynamic = 'force-dynamic';
const response = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store' },
});
class PageConflict extends Error {}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return response({ error: 'Send JSON.' }, 415);
  const { id } = await ctx.params;
  const [inv, user, body] = await Promise.all([
    getInvitation(id), currentUserFromRequest(request),
    request.json().catch(() => null) as Promise<Record<string, unknown> | null>,
  ]);
  if (!inv || !user || !canManage(inv, user) || !eventPagesAllowed(await ownerPlan(inv.ownerId))) {
    return response({ error: 'Event Page unavailable.' }, 404);
  }
  const action = body?.action;
  if (action !== 'save' && action !== 'publish' && action !== 'unpublish') return response({ error: 'Invalid action.' }, 400);
  if (action !== 'save' && !isOwner(inv, user)) return response({ error: 'Only the owner can publish or unpublish.' }, 403);
  if (action === 'publish' && !await hasContentRules('user:' + user.id)) {
    return response({ error: 'Accept the content rules before publishing.', code: 'CONTENT_RULES_REQUIRED' }, 403);
  }
  const config = action === 'unpublish' ? null : parseEventPage(body?.config, { allowIncomplete: action === 'save' });
  if (action !== 'unpublish' && !config) return response({ error: 'Complete the title and any schedule or FAQ entries before saving.' }, 400);
  if (action === 'publish' && config?.visibility === 'public' &&
      failsModerationFilter([config.title, config.description, config.publicHost ?? '', config.publicArea ?? ''].join(' '))) {
    return response({ error: 'Please revise the public event text before publishing.' }, 400);
  }
  if (action === 'publish' && imageUrls(inv).some(isLegacyPublicImageUrl)) {
    return response({ error: 'Replace or remove images using old public storage links before publishing a private invitation.' }, 409);
  }
  const images = [
    config?.customBackground?.image,
    ...(config ? eventPageAssetImages(config) : []),
  ].filter((image): image is string => Boolean(image));
  const existingImages = new Set(imageUrls(inv));
  for (const image of images) {
    const imageOwner = image.split('/')[4];
    if (imageOwner !== user.id && imageOwner !== inv.ownerId && !existingImages.has(image)) {
      return response({ error: 'Choose an image uploaded by the event owner or your account.' }, 403);
    }
  }
  try {
    const updated = await mutateInvitation(id, current => {
      if (current.ownerId !== inv.ownerId ||
          (current.ownerId !== user.id && !current.collaboratorAccountIds?.includes(user.id)) ||
          (action !== 'save' && current.ownerId !== user.id)) throw new PageConflict('Access changed. Reload the editor.');
      const previous: EventPageState = current.eventPage ?? { draft: initialEventPage(current.event), version: 0 };
      if (body?.version !== previous.version) throw new PageConflict('This page changed in another session. Reload before saving.');
      current.eventPage = {
        ...previous, ...(config ? { draft: config } : {}), version: previous.version + 1,
        ...(config ? { retainedImages: retainedEventPageImages(previous, config) } : {}),
      };
      if (action === 'publish' && config) {
        current.settings.visibility = 'private';
        current.eventPage.published = config;
        current.eventPage.publishedAt = new Date().toISOString();
      } else if (action === 'unpublish') {
        delete current.eventPage.published;
        delete current.eventPage.publishedAt;
      }
    });
    if (!updated) return response({ error: 'Invitation not found.' }, 404);
    const retained = new Set(imageUrls(updated));
    await discardImages(imageUrls(inv).filter(url => !retained.has(url)));
    const page = updated.eventPage!;
    return response({ page: {
      draft: page.draft, version: page.version,
      ...(page.published ? { published: page.published, publishedAt: page.publishedAt } : {}),
    } });
  } catch (error) {
    if (error instanceof PageConflict) return response({ error: error.message }, 409);
    throw error;
  }
}
