import { validTimeZone } from './account-settings';
import { isOwner } from './access';
import type { SessionUser } from './auth';
import { DESIGNS } from './designs';
import type { Invitation } from './types';

type MobileFields = {
  title?: string;
  host?: string;
  occasion?: string;
  location?: string;
  address?: string;
  startsAt?: string | null;
  timeZone?: string;
  design?: string;
  description?: string;
  dressCode?: string;
  giftNote?: string;
};

type Parsed = { ok: true; value: MobileFields } | { ok: false; error: string };

/** Bound request bodies before decoding JSON. */
export async function readMobileInvitationBody(request: Request): Promise<unknown> {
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
      if (size > 8192) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch { return null; }
  finally { reader.releaseLock(); }
}

/** Accept a small set of fields only. In particular, ownership, access and
 * invitation settings can never be supplied by the native client. */
export function parseMobileFields(body: unknown, creating: boolean): Parsed {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid invitation details.' };
  }
  const input = body as Record<string, unknown>;
  const value: MobileFields = {};
  const limits = { title: 100, host: 100, occasion: 100, location: 160, address: 200,
    description: 1000, dressCode: 160, giftNote: 500 } as const;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== 'string' || input[key].length > limits[key]) {
      return { ok: false, error: `Enter a valid ${key} (up to ${limits[key]} characters).` };
    }
    value[key] = input[key].trim();
  }
  if (input.timeZone !== undefined) {
    if (typeof input.timeZone !== 'string' || !validTimeZone(input.timeZone.trim())) {
      return { ok: false, error: 'Choose a valid event timezone.' };
    }
    value.timeZone = input.timeZone.trim();
  }
  if (input.startsAt !== undefined) {
    if (input.startsAt === null || input.startsAt === '') value.startsAt = null;
    else {
      if (typeof input.startsAt !== 'string' || input.startsAt.length > 40 ||
          !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/i.test(input.startsAt)) {
        return { ok: false, error: 'Choose a valid event date and time with a timezone offset.' };
      }
      const date = new Date(input.startsAt);
      // Leave room for the default four-hour duration.
      if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1900 || date.getUTCFullYear() > 9998) {
        return { ok: false, error: 'Choose a valid event date and time.' };
      }
      value.startsAt = date.toISOString();
    }
  }
  if (creating && input.design !== undefined) {
    if (typeof input.design !== 'string' || !DESIGNS.some((design) => design.slug === input.design)) {
      return { ok: false, error: 'Choose an available invitation design.' };
    }
    value.design = input.design;
  }
  return { ok: true, value };
}

/** Apply the quick setup fields to the card layers used by the web editor. */
export function applyMobileFields(inv: Invitation, fields: MobileFields, creating = false) {
  const layer = (name: string) => inv.card.layers.find((item) => item.name === name);
  const setLayer = (name: string, text: string) => {
    const item = layer(name);
    if (item) { item.text = text; item.visible = Boolean(text); }
  };
  const oldTitle = inv.title;
  const oldHost = inv.event.host;
  if (creating) {
    inv.title = 'Untitled invitation';
    inv.subject = "You're invited";
    inv.event = { ...inv.event, title: 'Your event', host: '', startsAt: '', endsAt: '',
      location: '', address: '', description: '', dressCode: '' };
    inv.settings.deadline = null;
    for (const name of ['Hosts', 'Occasion', 'Date', 'Time', 'Venue', 'Address', 'Note']) setLayer(name, '');
    // Sample schedule and registry text should never appear on a blank draft.
    inv.blocks = [];
    const eyebrow = layer('Eyebrow');
    if (eyebrow) { eyebrow.text = 'Please join us'; eyebrow.visible = true; }
  }
  if (fields.title !== undefined) {
    const title = fields.title || 'Untitled invitation';
    inv.title = title;
    inv.event.title = fields.title || 'Your event';
    if (creating) inv.subject = `You're invited: ${title}`;
    if (creating || inv.subject === `You're invited: ${oldTitle}`) {
      inv.subject = fields.title ? `You're invited: ${fields.title}` : "You're invited";
    }
    if (creating || layer('Hosts')?.text === oldTitle) setLayer('Hosts', fields.title);
  }
  if (fields.host !== undefined) {
    inv.event.host = fields.host;
    if (!creating && layer('Hosts')?.text === oldHost && oldHost !== oldTitle) setLayer('Hosts', fields.host);
  }
  if (fields.occasion !== undefined) setLayer('Occasion', fields.occasion);
  if (fields.description !== undefined) inv.event.description = fields.description;
  if (fields.dressCode !== undefined) inv.event.dressCode = fields.dressCode;
  if (fields.giftNote !== undefined) inv.event.guestInfo = { ...inv.event.guestInfo, giftNote: fields.giftNote };
  if (fields.location !== undefined) {
    inv.event.location = fields.location;
    setLayer('Venue', fields.location);
  }
  if (fields.address !== undefined) {
    inv.event.address = fields.address;
    setLayer('Address', fields.address);
  }
  if (fields.timeZone !== undefined) inv.event.timeZone = fields.timeZone;
  if (fields.startsAt !== undefined || fields.timeZone !== undefined) {
    const previousInstant = inv.event.startsAt ? new Date(inv.event.startsAt).getTime() : null;
    const nextInstant = fields.startsAt ? new Date(fields.startsAt).getTime() : null;
    if (fields.startsAt !== undefined && previousInstant !== nextInstant) {
      const previousStart = new Date(inv.event.startsAt).getTime();
      const previousEnd = new Date(inv.event.endsAt).getTime();
      const duration = previousEnd - previousStart;
      inv.event.startsAt = fields.startsAt ?? '';
      if (fields.startsAt) {
        const end = new Date(new Date(fields.startsAt).getTime() + (duration > 0 && duration < 30 * 86400000 ? duration : 4 * 3600000));
        // Rejecting out-of-range input in the parser and bounding duration keeps
        // this date representable, including near the end of the supported range.
        inv.event.endsAt = end.toISOString();
      } else inv.event.endsAt = '';
      inv.settings.deadline = null;
    }
    const date = new Date(inv.event.startsAt);
    if (inv.event.startsAt && Number.isFinite(date.getTime())) {
      const timeZone = inv.event.timeZone && validTimeZone(inv.event.timeZone) ? inv.event.timeZone : 'UTC';
      const dateText = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone });
      const minute = new Intl.DateTimeFormat('en-US', { timeZone, minute: 'numeric' }).format(date);
      const timeText = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: minute === '0' ? undefined : '2-digit', timeZone });
      setLayer('Date', dateText);
      setLayer('Time', timeText);
    } else {
      setLayer('Date', '');
      setLayer('Time', '');
    }
  }
}

export function mobileInvitationSummary(inv: Invitation, user: SessionUser) {
  return {
    id: inv.id, title: inv.title, startsAt: inv.event.startsAt || null,
    location: inv.event.location, address: inv.event.address, host: inv.event.host,
    occasion: inv.card.layers.find((layer) => layer.name === 'Occasion')?.text ?? '',
    timeZone: inv.event.timeZone || 'UTC',
    role: isOwner(inv, user) ? 'owner' as const : 'co-host' as const,
    guestCount: inv.guests.length,
    visibility: inv.settings.visibility ?? 'link-only',
  };
}
