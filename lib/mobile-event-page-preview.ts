import { eventPageSections, type EventPageConfig } from './event-page';
import { EVENT_PAGE_THEMES } from './event-page-themes';
import type { Invitation } from './types';

type PreviewItem = { title?: string; text?: string; time?: string; url?: string };
type PreviewSection = { key: string; title: string; items: PreviewItem[] };

/** Host-only context for the native draft preview. No guest records are included. */
export function mobileEventPagePreview(inv: Invitation, draft: EventPageConfig) {
  const sections: PreviewSection[] = [];
  const add = (key: string, title: string, items: PreviewItem[]) => sections.push({ key, title, items });
  const filled = (items: PreviewItem[]) => items.filter(x => x.text?.trim() || x.title || x.url);
  const links = (items: { label: string; url: string }[] = []) => items
    .filter(item => {
      try {
        const url = new URL(item.url);
        return Boolean(item.label.trim()) && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
      } catch { return false; }
    }).map(item => ({ title: item.label, url: item.url }));
  add('sessions', 'Event sessions', (draft.sessions ?? []).filter(x => x.title.trim())
    .map(x => ({ title: x.title, time: x.startsAt, text: x.description })));
  add('venue', 'Venue guide', [
    { title: 'Address', text: draft.venue?.address }, { title: 'Arrival', text: draft.venue?.arrival },
    { title: 'Parking', text: draft.venue?.parking }, { title: 'Accessibility', text: draft.venue?.accessibility },
  ].filter(x => x.text?.trim()));
  add('details', 'Guest information', [
    { title: 'Parking', text: draft.details?.parking }, { title: 'Accessibility', text: draft.details?.accessibility },
  ].filter(x => x.text?.trim()));
  add('links', 'Useful links', links(draft.links));
  add('updates', 'Host updates', (inv.updates ?? []).map(x => ({ text: x.message, time: x.createdAt })));
  add('dressCode', 'Dress code', filled([
    { text: draft.dressCode?.text ?? draft.details?.dressCode },
    ...(draft.dressCode?.colors ?? []).map(color => ({ title: color })),
  ]));
  add('travel', 'Travel', filled([{ text: draft.travel?.text ?? draft.details?.travel }, ...links(draft.travel?.links)]));
  add('recap', 'Event recap', filled(draft.recap?.enabled
    ? [{ title: draft.recap.title, text: draft.recap.message }] : []));
  add('gallery', 'Gallery', []);
  const palettes = Object.fromEntries(Object.entries(EVENT_PAGE_THEMES).map(([key, p]) => [key, {
    background: p.background.match(/#[\da-f]{6}/gi)?.at(-1) ?? p.surface,
    surface: p.surface, ink: p.ink, muted: p.muted, line: p.line, accent: p.accent,
  }]));
  return {
    host: inv.event.host, location: inv.event.location, address: inv.event.address,
    startsAt: inv.event.startsAt, timeZone: inv.event.timeZone || 'UTC',
    publicHost: draft.publicHost ?? '', publicArea: draft.publicArea ?? '',
    sectionOrder: eventPageSections(draft), sections, palettes,
    customColor: draft.customBackground?.color,
    hasBackgroundImage: draft.background === 'custom' && Boolean(draft.customBackground?.image),
    gallery: (draft.gallery ?? []).map(({ id, caption }) => ({ id, caption })),
  };
}
