import { NextResponse } from 'next/server';
import { canManage, isOwner } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import {
  EVENT_PAGE_BACKGROUNDS, EVENT_PAGE_SECTIONS, initialEventPage, parseEventPage,
  type EventPageConfig, type EventPageState,
} from '@/lib/event-page';
import { EVENT_PAGE_BODY_FONT_OPTIONS, EVENT_PAGE_FONT_OPTIONS, EVENT_PAGE_LAYOUT_OPTIONS } from '@/lib/event-page-appearance';
import { eventPagesAllowed } from '@/lib/plan-caps';
import { retainedEventPageImages } from '@/lib/images';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import type { Invitation } from '@/lib/types';
import { mobileEventPagePreview } from '@/lib/mobile-event-page-preview';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const respond = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store' },
});
class Conflict extends Error {}

function pageState(inv: Invitation): EventPageState {
  return inv.eventPage ?? { draft: initialEventPage(inv.event), version: 0 };
}

function summary(inv: Invitation, allowed: boolean, owner: boolean) {
  const page = pageState(inv);
  const d = page.draft;
  return {
    allowed, owner, version: page.version, published: Boolean(page.published),
    preview: mobileEventPagePreview(inv, d),
    draft: {
      title: d.title, description: d.description,
      layout: d.layout ?? 'editorial', font: d.font ?? 'inherit', bodyFont: d.bodyFont ?? 'auto',
      background: d.background ?? 'default', visibility: d.visibility ?? 'private', showUpdates: d.showUpdates,
      hiddenSections: d.hiddenSections ?? [], sectionAudience: d.sectionAudience ?? {},
      schedule: d.schedule, faqs: d.faqs, locationNotes: d.locationNotes,
      registry: {
        note: d.registry?.note ?? '',
        links: (d.registry?.links ?? []).map(({ id, label, url }) => ({ id, label, url })),
      },
    },
  };
}

/** Keep the native editor's payload bounded even when a draft has many sections. */
async function readBody(request: Request): Promise<unknown> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 65536) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch { return null; } finally { reader.releaseLock(); }
}

const options = {
  layouts: EVENT_PAGE_LAYOUT_OPTIONS,
  fonts: EVENT_PAGE_FONT_OPTIONS,
  bodyFonts: EVENT_PAGE_BODY_FONT_OPTIONS,
  backgrounds: EVENT_PAGE_BACKGROUNDS.filter(item => item !== 'custom'),
  sections: EVENT_PAGE_SECTIONS,
};
function optionsFor(inv: Invitation) {
  return {
    ...options,
    backgrounds: pageState(inv).draft.customBackground
      ? [...options.backgrounds, 'custom'] : options.backgrounds,
  };
}

export async function GET(request: Request, context: Context) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return respond({ error: 'Sign in again to continue.' }, 401);
    const { id } = await context.params;
    const inv = await getInvitation(id);
    if (!inv || !canManage(inv, user)) return respond({ error: 'Invitation not found.' }, 404);
    return respond({ ...summary(inv, eventPagesAllowed(await ownerPlan(inv.ownerId)), isOwner(inv, user)), options: optionsFor(inv) });
  } catch { return respond({ error: 'Event Page is temporarily unavailable.' }, 503); }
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
    const body = await readBody(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return respond({ error: 'Invalid draft.' }, 400);
    const { version, changes } = body as Record<string, unknown>;
    if (typeof version !== 'number' || !Number.isSafeInteger(version) || !changes ||
        typeof changes !== 'object' || Array.isArray(changes)) return respond({ error: 'Invalid draft.' }, 400);
    const input = changes as Record<string, unknown>;
    const allowed = new Set([
      'title', 'description', 'layout', 'font', 'bodyFont', 'background', 'hiddenSections', 'sectionAudience',
      'schedule', 'faqs', 'locationNotes', 'registry', 'showUpdates',
    ]);
    if (Object.keys(input).some(key => !allowed.has(key))) {
      return respond({ error: 'Unsupported draft setting.' }, 400);
    }
    const updated = await mutateInvitation(id, current => {
      if (!canManage(current, user) || current.ownerId !== inv.ownerId) throw new Conflict('Access changed. Reload the editor.');
      const page = pageState(current);
      if (version !== page.version) throw new Conflict('This page changed elsewhere. Reload before saving.');
      if (input.background === 'custom' && !page.draft.customBackground) {
        throw new Conflict('Set a custom background in the web editor first.');
      }
      const draft: Record<string, unknown> = { ...page.draft, ...input };
      if (input.registry !== undefined) {
        if (!input.registry || typeof input.registry !== 'object' || Array.isArray(input.registry)) {
          throw new Conflict('Check the registry details.');
        }
        const registry = input.registry as Record<string, unknown>;
        if (!Array.isArray(registry.links)) throw new Conflict('Check the registry links.');
        const existing = new Map((page.draft.registry?.links ?? []).map(link => [link.id, link]));
        draft.registry = {
          note: registry.note,
          links: registry.links.map((item: unknown) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Conflict('Check the registry links.');
            const link = item as Record<string, unknown>;
            // Retain web-managed product images and metadata, but never accept them from mobile.
            const old = typeof link.id === 'string' ? existing.get(link.id) : undefined;
            if (old && old.url !== link.url) {
              return { ...old, id: link.id, label: link.label, url: link.url, title: undefined, siteName: undefined,
                ...(old.title ? { image: undefined } : {}) };
            }
            return { ...old, id: link.id, label: link.label, url: link.url,
              ...(old?.title && old.label !== link.label ? { title: link.label } : {}) };
          }),
        };
      }
      const parsed = parseEventPage(draft, { allowIncomplete: true });
      if (!parsed) throw new Conflict('Check the page fields before saving.');
      const config = parsed as EventPageConfig;
      current.eventPage = { ...page, draft: config, retainedImages: retainedEventPageImages(page, config), version: page.version + 1 };
      // Publishing is an explicit owner action on the separate publishing endpoint.
    });
    if (!updated) return respond({ error: 'Invitation not found.' }, 404);
    return respond({ ...summary(updated, true, isOwner(updated, user)), options: optionsFor(updated) });
  } catch (error) {
    if (error instanceof Conflict) return respond({ error: error.message }, 409);
    return respond({ error: 'Could not save the Event Page draft.' }, 503);
  }
}
