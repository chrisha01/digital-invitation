import { guestHeads } from './checkin';
import { findSeat } from './seating';
import { privateImageUrl } from './storage';
import { isConfirmedAttendee } from './rsvp-status';
import { validGiftUrl } from './guest-info';
import type { EventUpdate, Guest, Invitation } from './types';

/**
 * Everything a guest page is allowed to know about an invitation.
 *
 * The stored document carries every guest's email, phone, dietary notes,
 * accessibility needs and private message. A client component's props are
 * serialised into the page it renders, so the guest page must be handed this
 * projection — never the document. Adding a field here is a deliberate act;
 * forgetting one fails quietly, which is why the type is explicit rather than
 * `Partial<Invitation>`.
 */
export type GuestFacingInvitation = Pick<
  Invitation,
  | 'id'
  | 'designSlug'
  | 'title'
  | 'card'
  | 'envelope'
  | 'backdrop'
  | 'event'
  | 'settings'
  | 'page'
  | 'blocks'
> & {
  /** Confirmed names, and only when the host chose to show the guest list. */
  guestNames: string[];
  /** Host posts, plus anonymous reply timestamps; no guest identity or reply data. */
  updates: EventUpdate[];
  rsvpMomentum: boolean;
  /** Heads expected, for the "N guests in all" line. */
  headcount: number;
  /** This guest's plus-ones, as the reply form prefills them. */
  companions: string[];
  /** The final seating assignment, reduced to what the guest is told. */
  seat: { tableName: string; chair: number } | null;
};

/**
 * Who is looking at the guest page, and how much that is worth. A signed
 * personal link sets `guest` and earns a pass. A link that names a guest but
 * cannot prove it sets neither: the id alone is not evidence, so no name is
 * printed and the page explains the link is out of date.
 */
export type GuestPageViewer = {
  guest: Guest | null;
  name: string | null;
  /** Signature to send back with a reply; null unless the link proved it. */
  token: string | null;
  /** This guest's entry pass, which only a signed link can show. */
  passSvg: string | null;
  /** A link named a guest whose signature no longer verifies, or who is gone. */
  linkExpired: boolean;
};

/**
 * Where the guest page should point an image.
 *
 * Without object storage a picture is kept in the document as a base64 data
 * URL. Sent as-is it travels twice — once in the rendered card, once in the
 * serialised props — so a 500 kB photo made a 1.4 MB page. Pointing at a route
 * keeps the document off the page entirely and lets the browser cache the
 * picture, keyed by the version this invitation last saved.
 */
function imageSource(
  invitationId: string,
  updatedAt: string | undefined,
  value: string | null | undefined,
  slot: 'photo' | 'portrait' | 'backdrop' | 'registry' | `gift-${string}`,
  privateEvent: boolean,
  guestProof?: { guestId: string; token: string },
): string | null {
  if (!value) return null;
  let source: string;
  if (!value.startsWith('data:')) {
    source = privateImageUrl(value);
    // A third-party URL cannot enforce Gatherly's guest-specific access check.
    // Don't disclose it from a private invitation page.
    if (privateEvent && !source.startsWith('/api/images/')) return null;
  } else {
    const version = encodeURIComponent(updatedAt ?? '');
    source = `/api/invitations/${encodeURIComponent(invitationId)}/photo/${slot}?v=${version}`;
  }
  if (!privateEvent) return source;
  const query = new URLSearchParams();
  if (source.startsWith('/api/images/')) query.set('i', invitationId);
  if (guestProof) {
    query.set('g', guestProof.guestId);
    query.set('t', guestProof.token);
  }
  const queryString = query.toString();
  return queryString ? `${source}${source.includes('?') ? '&' : '?'}${queryString}` : source;
}

export type SavedReplyGuest = Guest & { replyCompanions?: string[] };

export function replyCompanions(guests: Guest[], guest: Guest): string[] {
  return guests
    .filter((row) => row.companionOf === guest.id)
    .map((row) => (row.name === `Guest of ${guest.name}` ? '' : row.name));
}

export function guestFacing(
  invitation: Invitation,
  guest: Guest | null,
  guestProof?: { guestId: string; token: string },
): GuestFacingInvitation {
  const privateEvent = invitation.settings.visibility === 'private';
  const confirmed = invitation.guests.filter(isConfirmedAttendee);
  const seat =
    guest && isConfirmedAttendee(guest) && invitation.seating?.finalized
      ? findSeat(invitation.seating, guest.id)
      : null;
  const photo = imageSource(invitation.id, invitation.updatedAt, invitation.card.photo, 'photo', privateEvent, guestProof);
  const portrait = imageSource(
    invitation.id,
    invitation.updatedAt,
    invitation.card.portrait ?? null,
    'portrait',
    privateEvent,
    guestProof,
  );
  const backdropImage = imageSource(
    invitation.id,
    invitation.updatedAt,
    invitation.backdrop?.image ?? null,
    'backdrop',
    privateEvent,
    guestProof,
  );
  const registryImage = imageSource(
    invitation.id,
    invitation.updatedAt,
    invitation.event.guestInfo?.registryImage ?? null,
    'registry',
    privateEvent,
    guestProof,
  );
  const gifts = invitation.event.guestInfo?.gifts?.filter(gift => validGiftUrl(gift.url)).map(gift => {
    const image = imageSource(invitation.id, invitation.updatedAt, gift.image, `gift-${gift.id}`, privateEvent, guestProof);
    return { ...gift, image: image ?? undefined };
  });

  return {
    id: invitation.id,
    designSlug: invitation.designSlug,
    title: invitation.title,
    card: { ...invitation.card, photo, portrait },
    envelope: invitation.envelope,
    backdrop: { ...invitation.backdrop, image: backdropImage },
    event: invitation.event.guestInfo
      ? { ...invitation.event, guestInfo: { ...invitation.event.guestInfo, registryImage: registryImage ?? undefined,
        ...(gifts ? { gifts } : {}) } }
      : invitation.event,
    settings: invitation.settings,
    page: invitation.page,
    blocks: invitation.blocks,
    guestNames: invitation.settings.showGuestList ? confirmed.map((row) => row.name) : [],
    updates: (invitation.updates ?? []).slice(-10).reverse(),
    rsvpMomentum: invitation.settings.showGuestList && confirmed.length > 0,
    headcount: confirmed.reduce((sum, row) => sum + guestHeads(row), 0),
    companions: guest ? replyCompanions(invitation.guests, guest) : [],
    seat: seat ? { tableName: seat.table.name, chair: seat.chair } : null,
  };
}
