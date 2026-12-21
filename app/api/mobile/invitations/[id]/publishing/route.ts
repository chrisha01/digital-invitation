import { NextResponse } from 'next/server';
import { canManage, isOwner } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { initialEventPage, parseEventPage, type EventPageState } from '@/lib/event-page';
import { imageUrls, retainedEventPageImages } from '@/lib/images';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { eventPagesAllowed } from '@/lib/plan-caps';
import { isLegacyPublicImageUrl } from '@/lib/storage';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import type { Invitation } from '@/lib/types';
import { hasContentRules } from '@/lib/content-rules';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const respond = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store' },
});
class Conflict extends Error {}

function pageState(inv: Invitation): EventPageState {
  return inv.eventPage ?? { draft: initialEventPage(inv.event), version: 0 };
}
function summary(inv: Invitation, owner: boolean, allowed: boolean) {
  const page = pageState(inv);
  const draft = page.draft;
  return {
    allowed, owner, version: page.version,
    draft: {
      title: draft.title, description: draft.description, visibility: draft.visibility ?? 'private',
      publicArea: draft.publicArea ?? '', publicHost: draft.publicHost ?? '',
      allowRequests: draft.allowRequests === true,
      hasPublicLocation: Boolean(draft.publicLocation),
    },
    published: page.published ? { visibility: page.published.visibility ?? 'private' } : null,
  };
}

export async function GET(request: Request, context: Context) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return respond({ error: 'Sign in again to continue.' }, 401);
    const { id } = await context.params;
    const inv = await getInvitation(id);
    if (!inv || !canManage(inv, user)) return respond({ error: 'Invitation not found.' }, 404);
    return respond(summary(inv, isOwner(inv, user), eventPagesAllowed(await ownerPlan(inv.ownerId))));
  } catch {
    return respond({ error: 'Publishing settings are temporarily unavailable.' }, 503);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return respond({ error: 'Sign in again to continue.' }, 401);
    const { id } = await context.params;
    const inv = await getInvitation(id);
    if (!inv || !canManage(inv, user)) return respond({ error: 'Invitation not found.' }, 404);
    if (!eventPagesAllowed(await ownerPlan(inv.ownerId))) {
      return respond({ error: 'Event Pages are available on Letter and Suite.' }, 403);
    }
    const body = await readMobileInvitationBody(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return respond({ error: 'Invalid settings.' }, 400);
    const input = body as Record<string, unknown>;
    const action = input.action;
    if (action !== 'save' && action !== 'publish' && action !== 'unpublish') return respond({ error: 'Invalid action.' }, 400);
    if (action !== 'save' && !isOwner(inv, user)) return respond({ error: 'Only the owner can publish or unpublish.' }, 403);
    if (action === 'publish' && !await hasContentRules('user:' + user.id)) {
      return respond({ error: 'Accept the content rules before publishing.', code: 'CONTENT_RULES_REQUIRED' }, 403);
    }
    if (typeof input.version !== 'number' || !Number.isSafeInteger(input.version)) return respond({ error: 'Reload publishing settings.' }, 400);
    const raw = input.settings;
    if (action !== 'unpublish' && (!raw || typeof raw !== 'object' || Array.isArray(raw))) {
      return respond({ error: 'Invalid settings.' }, 400);
    }
    const fields = (raw ?? {}) as Record<string, unknown>;
    if (action !== 'unpublish' && (
      typeof fields.title !== 'string' || fields.title.length > 100 ||
      typeof fields.description !== 'string' || fields.description.length > 1500 ||
      (fields.visibility !== 'private' && fields.visibility !== 'public') ||
      typeof fields.publicArea !== 'string' || fields.publicArea.length > 100 ||
      typeof fields.publicHost !== 'string' || fields.publicHost.length > 100 ||
      typeof fields.allowRequests !== 'boolean'
    )) return respond({ error: 'Check the page title, description and visibility.' }, 400);
    if (action === 'publish' && imageUrls(inv).some(isLegacyPublicImageUrl)) {
      return respond({ error: 'Replace old public storage images in the web editor before publishing.' }, 409);
    }
    const updated = await mutateInvitation(id, current => {
      if (!canManage(current, user) || current.ownerId !== inv.ownerId ||
          (action !== 'save' && !isOwner(current, user))) throw new Conflict('Access changed. Reload settings.');
      if (action === 'publish' && imageUrls(current).some(isLegacyPublicImageUrl)) {
        throw new Conflict('Replace old public storage images in the web editor before publishing.');
      }
      const previous = pageState(current);
      if (input.version !== previous.version) throw new Conflict('This page changed elsewhere. Reload before saving.');
      const config = action === 'unpublish' ? null : parseEventPage({
        ...previous.draft,
        title: fields.title, description: fields.description, visibility: fields.visibility,
        publicArea: fields.publicArea, publicHost: fields.publicHost,
        allowRequests: fields.visibility === 'public' && fields.allowRequests,
        ...(fields.visibility === 'public' && previous.draft.visibility !== 'public' ? { showUpdates: false } : {}),
        ...(fields.visibility === 'public' && (previous.draft.cover === 'card' || previous.draft.cover === 'backdrop')
          ? { cover: 'theme' } : {}),
      }, { allowIncomplete: action === 'save' });
      if (action !== 'unpublish' && !config) throw new Conflict('Complete the page details before publishing.');
      current.eventPage = { ...previous, ...(config ? { draft: config, retainedImages: retainedEventPageImages(previous, config) } : {}), version: previous.version + 1 };
      if (action === 'publish' && config) {
        current.settings.visibility = 'private';
        current.eventPage.published = config;
        current.eventPage.publishedAt = new Date().toISOString();
      } else if (action === 'unpublish') {
        delete current.eventPage.published;
        delete current.eventPage.publishedAt;
      }
    });
    if (!updated) return respond({ error: 'Invitation not found.' }, 404);
    return respond(summary(updated, isOwner(updated, user), true));
  } catch (error) {
    if (error instanceof Conflict) return respond({ error: error.message }, 409);
    return respond({ error: 'Could not save publishing settings.' }, 503);
  }
}
