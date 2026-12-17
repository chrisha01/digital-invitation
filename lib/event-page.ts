import { EVENT_PAGE_BODY_FONT_OPTIONS, EVENT_PAGE_FONT_OPTIONS, EVENT_PAGE_LAYOUT_OPTIONS, type EventPageBodyFont, type EventPageFont, type EventPageLayout } from './event-page-appearance';
import type { GuestGift } from './types';
export type { EventPageBodyFont, EventPageFont, EventPageLayout } from './event-page-appearance';

export const EVENT_PAGE_SECTIONS = ['schedule', 'sessions', 'location', 'venue', 'details', 'links', 'faqs', 'updates', 'registry', 'dressCode', 'travel', 'gallery', 'recap'] as const;
export type EventPageSection = typeof EVENT_PAGE_SECTIONS[number];
export type EventPageVisibility = 'private' | 'public';
export const EVENT_PAGE_BACKGROUNDS = [
  'default', 'custom', 'ivory', 'sage', 'rose', 'ocean', 'lavender', 'midnight',
  'spring-bloom', 'summer-coast', 'autumn-harvest', 'winter-frost',
  'christmas', 'halloween', 'thanksgiving', 'new-year', 'valentine', 'easter', 'lunar-new-year', 'diwali', 'eid', 'fiesta',
  'wedding', 'birthday', 'baby-shower', 'christening', 'graduation', 'anniversary', 'engagement',
] as const;
export type EventPageBackground = typeof EVENT_PAGE_BACKGROUNDS[number];
export type EventPageDetails = { dressCode: string; parking: string; accessibility: string; travel: string };
export type EventPageLink = { id: string; label: string; url: string };
export type EventPageRegistry = { note: string; links: (EventPageLink & Pick<GuestGift, 'image' | 'title' | 'siteName' | 'note' | 'quantity' | 'priority'>)[] };
export type EventPageDressCode = { text: string; colors: string[] };
export type EventPageTravel = { text: string; links: EventPageLink[] };
export type EventPageGalleryImage = { id: string; image: string; caption: string };
export type EventPageSession = { id: string; title: string; startsAt: string; endsAt: string; location: string; description: string };
export type EventPageVenue = { address: string; directionsUrl: string; parking: string; accessibility: string; arrival: string };
export type EventPageRecap = { enabled: boolean; title: string; message: string };
export type CustomEventBackground = {
  color: string; image?: string; fit: 'cover' | 'repeat';
  /** Percentages, with 50 centered and 0–100 tint strength. */
  positionX?: number; positionY?: number; tint?: number;
};

export const DEFAULT_BACKGROUND_TINT = 22;
export function backgroundImageControls(background: CustomEventBackground) {
  return { x: background.positionX ?? 50, y: background.positionY ?? 50, tint: background.tint ?? DEFAULT_BACKGROUND_TINT };
}

/** Only app-managed image URLs can be saved as backgrounds. */
export function isEventBackgroundImage(value: unknown): value is string {
  return typeof value === 'string' &&
    /^\/api\/images\/invitations\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9-]+\.(jpg|png|webp|gif|avif)$/i.test(value);
}

export type EventPageConfig = {
  title: string;
  description: string;
  cover: 'theme' | 'card' | 'backdrop' | 'garden';
  schedule: { id: string; time: string; title: string; detail: string }[];
  sessions?: EventPageSession[];
  venue?: EventPageVenue;
  recap?: EventPageRecap;
  sectionAudience?: Partial<Record<EventPageSection, 'all' | 'invited'>>;
  locationNotes: string;
  faqs: { id: string; question: string; answer: string }[];
  showUpdates: boolean;
  sectionOrder?: EventPageSection[];
  hiddenSections?: EventPageSection[];
  layout?: EventPageLayout;
  font?: EventPageFont;
  bodyFont?: EventPageBodyFont;
  background?: EventPageBackground;
  customBackground?: CustomEventBackground;
  /** Visibility of the published Event Page, independent of the invitation. */
  visibility?: EventPageVisibility;
  publicArea?: string;
  publicHost?: string;
  publicLocation?: { latitude: number; longitude: number };
  details?: EventPageDetails;
  links?: EventPageLink[];
  registry?: EventPageRegistry;
  dressCode?: EventPageDressCode;
  travel?: EventPageTravel;
  gallery?: EventPageGalleryImage[];
  allowRequests?: boolean;
};

/** All managed image slots in a snapshot, including those currently hidden. */
export function eventPageAssetImages(config?: EventPageConfig): string[] {
  return [
    ...(config?.registry?.links.flatMap(link => link.image ? [link.image] : []) ?? []),
    ...(config?.gallery?.map(item => item.image) ?? []),
  ];
}

/** Older published pages use the original section order and visibility. */
export function eventPageSections(config: EventPageConfig): EventPageSection[] {
  const order = config.sectionOrder ?? [];
  return [...new Set([...order, ...EVENT_PAGE_SECTIONS])];
}

export type EventPageState = {
  draft: EventPageConfig;
  published?: EventPageConfig;
  publishedAt?: string;
  /** Server-managed image references retained briefly for draft undo. */
  retainedImages?: { url: string; expiresAt: string }[];
  version: number;
};

export function initialEventPage(event: {
  title: string; description: string; dressCode?: string;
  guestInfo?: { parking?: string; accessibility?: string };
}): EventPageConfig {
  return {
    title: event.title || 'Your event', description: event.description || '',
    cover: 'theme', schedule: [], locationNotes: '', faqs: [], showUpdates: true,
    sectionOrder: [...EVENT_PAGE_SECTIONS], hiddenSections: [],
    layout: 'editorial', background: 'default', visibility: 'private', publicArea: '', publicHost: '',
    details: { dressCode: event.dressCode || '', parking: event.guestInfo?.parking || '',
      accessibility: event.guestInfo?.accessibility || '', travel: '' },
    links: [],
  };
}

/** Drafts may contain unfinished fields. Published snapshots always use strict validation. */
export function parseEventPage(value: unknown, options: { allowIncomplete?: boolean } = {}): EventPageConfig | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const str = (x: unknown, max: number) => typeof x === 'string' && x.length <= max
    ? options.allowIncomplete ? x : x.trim() : null;
  const title = str(v.title, 100), description = str(v.description, 1500), locationNotes = str(v.locationNotes, 1000);
  if (title === null || (!options.allowIncomplete && !title) || description === null || locationNotes === null ||
      !['theme', 'card', 'backdrop', 'garden'].includes(String(v.cover)) || typeof v.showUpdates !== 'boolean' ||
      !Array.isArray(v.schedule) || v.schedule.length > 30 || !Array.isArray(v.faqs) || v.faqs.length > 30) return null;
  const schedule: EventPageConfig['schedule'] = [];
  const faqs: EventPageConfig['faqs'] = [];
  for (const item of v.schedule) {
    if (!item || typeof item !== 'object') return null;
    const id = str(item.id, 80), time = str(item.time, 80), name = str(item.title, 100), detail = str(item.detail, 500);
    if (!id || time === null || name === null || (!options.allowIncomplete && !name) || detail === null) return null;
    schedule.push({ id, time, title: name, detail });
  }
  for (const item of v.faqs) {
    if (!item || typeof item !== 'object') return null;
    const id = str(item.id, 80), question = str(item.question, 200), answer = str(item.answer, 1000);
    if (!id || question === null || answer === null || (!options.allowIncomplete && (!question || !answer))) return null;
    faqs.push({ id, question, answer });
  }
  if (new Set(schedule.map(x => x.id)).size !== schedule.length || new Set(faqs.map(x => x.id)).size !== faqs.length) return null;
  let sessions: EventPageSession[] | undefined;
  if (v.sessions !== undefined) {
    if (!Array.isArray(v.sessions) || v.sessions.length > 50) return null;
    sessions = [];
    const timestamp = (input: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(input) && Number.isFinite(Date.parse(input));
    for (const item of v.sessions) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const id = str(item.id, 80), title = str(item.title, 100), startsAt = str(item.startsAt, 40);
      const endsAt = str(item.endsAt, 40), location = str(item.location, 200), description = str(item.description, 1000);
      if (!id || !/^[A-Za-z0-9_-]+$/.test(id) || title === null || startsAt === null || endsAt === null ||
          location === null || description === null || (!options.allowIncomplete && (!title || !startsAt)) ||
          (startsAt && !timestamp(startsAt)) || (endsAt && !timestamp(endsAt)) ||
          (!options.allowIncomplete && startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt))) return null;
      sessions.push({ id, title, startsAt, endsAt, location, description });
    }
    if (new Set(sessions.map(item => item.id)).size !== sessions.length) return null;
  }
  let venue: EventPageVenue | undefined;
  if (v.venue !== undefined) {
    if (!v.venue || typeof v.venue !== 'object' || Array.isArray(v.venue)) return null;
    const d = v.venue as Record<string, unknown>;
    const address = str(d.address, 500), directionsUrl = str(d.directionsUrl, 2048), parking = str(d.parking, 500);
    const accessibility = str(d.accessibility, 500), arrival = str(d.arrival, 1000);
    if (address === null || directionsUrl === null || parking === null || accessibility === null || arrival === null) return null;
    if (directionsUrl && !options.allowIncomplete) {
      try {
        const url = new URL(directionsUrl);
        if (!['https:', 'http:'].includes(url.protocol) || !url.hostname || url.username || url.password) return null;
      } catch { return null; }
    }
    venue = { address, directionsUrl, parking, accessibility, arrival };
  }
  let recap: EventPageRecap | undefined;
  if (v.recap !== undefined) {
    if (!v.recap || typeof v.recap !== 'object' || Array.isArray(v.recap)) return null;
    const r = v.recap as Record<string, unknown>;
    const title = str(r.title, 100), message = str(r.message, 1500);
    if (typeof r.enabled !== 'boolean' || title === null || message === null) return null;
    recap = { enabled: r.enabled, title, message };
  }
  let sectionAudience: EventPageConfig['sectionAudience'];
  if (v.sectionAudience !== undefined) {
    if (!v.sectionAudience || typeof v.sectionAudience !== 'object' || Array.isArray(v.sectionAudience)) return null;
    sectionAudience = {};
    for (const [key, audience] of Object.entries(v.sectionAudience)) {
      if (!EVENT_PAGE_SECTIONS.includes(key as EventPageSection) || (audience !== 'all' && audience !== 'invited')) return null;
      sectionAudience[key as EventPageSection] = audience;
    }
  }
  const sections = (x: unknown): x is EventPageSection[] => Array.isArray(x) &&
    x.length <= EVENT_PAGE_SECTIONS.length && new Set(x).size === x.length &&
    x.every(s => EVENT_PAGE_SECTIONS.includes(s as EventPageSection));
  if (v.sectionOrder !== undefined && !sections(v.sectionOrder) ||
      v.hiddenSections !== undefined && !sections(v.hiddenSections)) return null;
  if (v.layout !== undefined && !EVENT_PAGE_LAYOUT_OPTIONS.some(option => option.value === v.layout)) return null;
  if (v.font !== undefined && !EVENT_PAGE_FONT_OPTIONS.some(option => option.value === v.font)) return null;
  if (v.bodyFont !== undefined && !EVENT_PAGE_BODY_FONT_OPTIONS.some(option => option.value === v.bodyFont)) return null;
  if (v.background !== undefined && !EVENT_PAGE_BACKGROUNDS.includes(v.background as EventPageBackground)) return null;
  let customBackground: CustomEventBackground | undefined;
  if (v.customBackground !== undefined) {
    if (!v.customBackground || typeof v.customBackground !== 'object' || Array.isArray(v.customBackground)) return null;
    const c = v.customBackground as Record<string, unknown>;
    if (typeof c.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(c.color) ||
        (c.fit !== 'cover' && c.fit !== 'repeat') ||
        (c.image !== undefined && !isEventBackgroundImage(c.image))) return null;
    const percent = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100;
    if ((c.positionX !== undefined && !percent(c.positionX)) ||
        (c.positionY !== undefined && !percent(c.positionY)) ||
        (c.tint !== undefined && !percent(c.tint))) return null;
    customBackground = {
      color: c.color, fit: c.fit, ...(c.image ? { image: c.image as string } : {}),
      ...(c.positionX !== undefined ? { positionX: c.positionX as number } : {}),
      ...(c.positionY !== undefined ? { positionY: c.positionY as number } : {}),
      ...(c.tint !== undefined ? { tint: c.tint as number } : {}),
    };
  }
  if (v.background === 'custom' && !customBackground) return null;
  if (v.allowRequests !== undefined && typeof v.allowRequests !== 'boolean') return null;
  if (v.visibility !== undefined && v.visibility !== 'private' && v.visibility !== 'public') return null;
  if (v.visibility === 'public' && (v.cover === 'card' || v.cover === 'backdrop')) return null;
  const publicArea = v.publicArea === undefined ? undefined : str(v.publicArea, 100);
  const publicHost = v.publicHost === undefined ? undefined : str(v.publicHost, 100);
  if (publicArea === null || publicHost === null) return null;
  let publicLocation: EventPageConfig['publicLocation'];
  if (v.publicLocation !== undefined) {
    if (!v.publicLocation || typeof v.publicLocation !== 'object' || Array.isArray(v.publicLocation)) return null;
    const { latitude, longitude } = v.publicLocation as Record<string, unknown>;
    if (typeof latitude !== 'number' || !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
        typeof longitude !== 'number' || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return null;
    publicLocation = { latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100 };
  }
  let details: EventPageDetails | undefined;
  if (v.details !== undefined) {
    if (!v.details || typeof v.details !== 'object' || Array.isArray(v.details)) return null;
    const d = v.details as Record<string, unknown>;
    const dressCode = str(d.dressCode, 500), parking = str(d.parking, 500);
    const accessibility = str(d.accessibility, 500), travel = str(d.travel, 1000);
    if (dressCode === null || parking === null || accessibility === null || travel === null) return null;
    details = { dressCode, parking, accessibility, travel };
  }
  const parseLinks = (input: unknown): EventPageLink[] | null => {
    if (!Array.isArray(input) || input.length > 12) return null;
    const links: EventPageLink[] = [];
    for (const item of input) {
      if (!item || typeof item !== 'object') return null;
      const id = str(item.id, 80), label = str(item.label, 100), url = str(item.url, 2048);
      if (!id || label === null || url === null || (!options.allowIncomplete && (!label || !url))) return null;
      if (!options.allowIncomplete) {
        try {
          const parsed = new URL(url);
          if (!['https:', 'http:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) return null;
        } catch { return null; }
      }
      links.push({ id, label, url });
    }
    if (new Set(links.map(x => x.id)).size !== links.length) return null;
    return links;
  };
  let links: EventPageLink[] | undefined;
  if (v.links !== undefined) {
    const parsed = parseLinks(v.links);
    if (!parsed) return null;
    links = parsed;
  }
  const assetId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
  let registry: EventPageRegistry | undefined;
  if (v.registry !== undefined) {
    if (!v.registry || typeof v.registry !== 'object' || Array.isArray(v.registry)) return null;
    const r = v.registry as Record<string, unknown>;
    const note = str(r.note, 500);
    const parsed = parseLinks(r.links);
    if (note === null || !parsed || !parsed.every(link => assetId(link.id))) return null;
    registry = { note, links: [] };
    for (let i = 0; i < parsed.length; i++) {
      const raw = (r.links as Record<string, unknown>[])[i];
      const image = raw.image;
      const title = str(raw.title ?? '', 100), siteName = str(raw.siteName ?? '', 80);
      const giftNote = str(raw.note ?? '', 500);
      const quantity = raw.quantity;
      const priority = raw.priority;
      if (title === null || siteName === null || giftNote === null ||
          (quantity !== undefined && (!Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 99)) ||
          (priority !== undefined && priority !== 'favorite' && priority !== 'normal')) return null;
      if (image !== undefined && !isEventBackgroundImage(image)) return null;
      registry.links.push({ ...parsed[i], ...(image ? { image: image as string } : {}),
        ...(title ? { title } : {}), ...(siteName ? { siteName } : {}),
        ...(giftNote ? { note: giftNote } : {}), ...(quantity !== undefined ? { quantity: Number(quantity) } : {}),
        ...(priority ? { priority } : {}) });
    }
  }
  let dressCode: EventPageDressCode | undefined;
  if (v.dressCode !== undefined) {
    if (!v.dressCode || typeof v.dressCode !== 'object' || Array.isArray(v.dressCode)) return null;
    const d = v.dressCode as Record<string, unknown>;
    const text = str(d.text, 500);
    if (text === null || !Array.isArray(d.colors) || d.colors.length > 8 ||
        !d.colors.every(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) return null;
    dressCode = { text, colors: d.colors as string[] };
  }
  let travel: EventPageTravel | undefined;
  if (v.travel !== undefined) {
    if (!v.travel || typeof v.travel !== 'object' || Array.isArray(v.travel)) return null;
    const t = v.travel as Record<string, unknown>;
    const text = str(t.text, 1000), travelLinks = parseLinks(t.links);
    if (text === null || !travelLinks) return null;
    travel = { text, links: travelLinks };
  }
  let gallery: EventPageGalleryImage[] | undefined;
  if (v.gallery !== undefined) {
    if (!Array.isArray(v.gallery) || v.gallery.length > 12) return null;
    gallery = [];
    for (const item of v.gallery) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
      const caption = str(item.caption, 200);
      if (!assetId(item.id) || !isEventBackgroundImage(item.image) || caption === null) return null;
      gallery.push({ id: item.id, image: item.image, caption });
    }
    if (new Set(gallery.map(item => item.id)).size !== gallery.length) return null;
  }
  return {
    title, description, cover: v.cover as EventPageConfig['cover'], schedule, locationNotes, faqs, showUpdates: v.showUpdates,
    ...(sessions ? { sessions } : {}), ...(venue ? { venue } : {}),
    ...(recap ? { recap } : {}), ...(sectionAudience ? { sectionAudience } : {}),
    ...(v.sectionOrder !== undefined ? { sectionOrder: v.sectionOrder as EventPageSection[] } : {}),
    ...(v.hiddenSections !== undefined ? { hiddenSections: v.hiddenSections as EventPageSection[] } : {}),
    ...(v.layout !== undefined ? { layout: v.layout as EventPageLayout } : {}),
    ...(v.font !== undefined ? { font: v.font as EventPageFont } : {}),
    ...(v.bodyFont !== undefined ? { bodyFont: v.bodyFont as EventPageBodyFont } : {}),
    ...(v.background !== undefined ? { background: v.background as EventPageBackground } : {}),
    ...(customBackground ? { customBackground } : {}),
    ...(v.visibility !== undefined ? { visibility: v.visibility as EventPageVisibility } : {}),
    ...(publicArea !== undefined ? { publicArea } : {}),
    ...(publicHost !== undefined ? { publicHost } : {}),
    ...(publicLocation ? { publicLocation } : {}),
    ...(details ? { details } : {}), ...(links ? { links } : {}),
    ...(registry ? { registry } : {}), ...(dressCode ? { dressCode } : {}),
    ...(travel ? { travel } : {}), ...(gallery ? { gallery } : {}),
    ...(v.allowRequests !== undefined ? { allowRequests: v.allowRequests as boolean } : {}),
  };
}
