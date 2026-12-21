import { NextResponse } from 'next/server';
import { publicEventPageConfig } from '@/lib/event-page-access';
import { eventPageSections, type EventPageSection } from '@/lib/event-page';
import { eventInstant } from '@/lib/event-page-calendar';
import { eventPagesAllowed } from '@/lib/plan-caps';
import { rateGate } from '@/lib/rate-limit';
import { getInvitation, ownerPlan } from '@/lib/store';
import { moderationActor, moderationExcluded } from '@/lib/moderation';

export const dynamic = 'force-dynamic';

type Item = { title?: string; text?: string; time?: string; url?: string; image?: string };
type Section = { key: EventPageSection; title: string; items: Item[] };

function safeUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

/** Return only fields intended for a general public viewer. Never serialize the invitation or full config. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await rateGate(request, 'mobile-public-event-page', 120, 10 * 60 * 1000);
  if (!gate.ok) return gate.response;
  const respond = (body: object, status = 200) => gate.applyCookie(NextResponse.json(body, {
    status, headers: { 'cache-control': 'no-store' },
  }));
  const { id } = await params;
  if (!id || id.length > 160) return respond({ error: 'Event Page not found.' }, 404);
  try {
    const inv = await getInvitation(id);
    const published = inv?.eventPage?.published;
    if (!inv || !published || published.visibility !== 'public' || !await eventPagesAllowed(await ownerPlan(inv.ownerId))) {
      return respond({ error: 'Event Page not found.' }, 404);
    }
    const viewer = await moderationActor(request);
    const ownerKey = inv.ownerId ? 'user:' + inv.ownerId : undefined;
    if ((await moderationExcluded('event', id, [{ id, subject: ownerKey }], viewer?.key)).has(id)) {
      return respond({ error: 'Event Page not found.' }, 404);
    }
    const excludedPhotos = await moderationExcluded('photo', id,
      (published.gallery ?? []).map(photo => ({ id: photo.id, subject: ownerKey })), viewer?.key);
    const config = publicEventPageConfig(published);
    const sections: Section[] = [];
    const add = (key: EventPageSection, title: string, items: Item[]) => {
      if (items.length) sections.push({ key, title, items });
    };
    const linkItem = (link: { label: string; url: string }): Item[] => {
      const url = safeUrl(link.url);
      return link.label.trim() && url ? [{ title: link.label, url }] : [];
    };
    for (const key of eventPageSections(config)) {
      if (config.hiddenSections?.includes(key)) continue;
      switch (key) {
        case 'schedule': add(key, 'Schedule', config.schedule.filter(x => x.title.trim()).map(x => ({ title: x.title, time: x.time, text: x.detail }))); break;
        case 'sessions': add(key, 'Event sessions', (config.sessions ?? []).filter(x => x.title.trim()).map(x => ({ title: x.title, time: x.startsAt, text: x.description }))); break;
        case 'location': if (config.publicArea?.trim()) add(key, 'Location', [{ text: config.publicArea }]); break;
        case 'details': add(key, 'Guest information', [
          { title: 'Parking', text: config.details?.parking }, { title: 'Accessibility', text: config.details?.accessibility },
        ].filter(x => Boolean(x.text?.trim()))); break;
        case 'links': add(key, 'Useful links', (config.links ?? []).flatMap(linkItem)); break;
        case 'faqs': add(key, 'FAQs', config.faqs.filter(x => x.question.trim() && x.answer.trim()).map(x => ({ title: x.question, text: x.answer }))); break;
        case 'updates': if (config.showUpdates) add(key, 'Host updates', (inv.updates ?? []).map(x => ({ text: x.message, time: x.createdAt }))); break;
        case 'registry': add(key, 'Gift registry', [
          ...(config.registry?.note?.trim() ? [{ text: config.registry.note }] : []),
          ...(config.registry?.links ?? []).flatMap(link => linkItem({ label: link.title || link.label, url: link.url })),
        ]); break;
        case 'dressCode': add(key, 'Dress code', [
          ...(config.dressCode?.text?.trim() ? [{ text: config.dressCode.text }] : []),
          ...(config.dressCode?.colors ?? []).filter(color => /^#[\da-f]{6}$/i.test(color)).map(color => ({ title: color.toUpperCase() })),
        ]); break;
        case 'travel': add(key, 'Travel', [
          ...(config.travel?.text?.trim() ? [{ text: config.travel.text }] : []),
          ...(config.travel?.links ?? []).flatMap(linkItem),
        ]); break;
        case 'venue': {
          const venue = config.venue;
          if (!venue) break;
          const directions = safeUrl(venue.directionsUrl) || (venue.address.trim()
            ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(venue.address) : undefined);
          add(key, 'Venue guide', [
            ...(venue.address.trim() ? [{ title: 'Address', text: venue.address }] : []),
            ...([['Arrival', venue.arrival], ['Parking', venue.parking], ['Accessibility', venue.accessibility]] as const)
              .filter(([, value]) => value.trim()).map(([title, text]) => ({ title, text })),
            ...(directions ? [{ title: 'Open directions', url: directions }] : []),
          ]); break;
        }
        case 'gallery': add(key, 'Gallery', (config.gallery ?? []).filter(photo => !excludedPhotos.has(photo.id)).map(photo => ({
          title: photo.caption || undefined,
          image: '/api/event-pages/' + encodeURIComponent(id) + '/assets/gallery-' + encodeURIComponent(photo.id),
        }))); break;
        case 'recap': {
          const start = eventInstant(inv.event.startsAt), end = eventInstant(inv.event.endsAt);
          if (config.recap?.enabled && end !== null && (start === null || end > start) && Date.now() >= end) {
            add(key, 'Event recap', [{ title: config.recap.title, text: config.recap.message }]);
          }
          break;
        }
        default: break;
      }
    }
    return respond({ page: {
      id, title: config.title, description: config.description, host: config.publicHost || '',
      area: config.publicArea || '', startsAt: inv.event.startsAt || null,
      timeZone: inv.event.timeZone || 'UTC', background: config.background || 'paper', sections,
    } });
  } catch {
    return respond({ error: 'This Event Page is unavailable right now. Please try again.' }, 503);
  }
}
