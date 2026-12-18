import { layersForDesign, sampleLayers } from './defaults';
import { defaultBackdrop, defaultCard, defaultEnvelope, getDesign, resolveEnvelope, type Design } from './designs';
import { MAX_IMAGE_BYTES, objectKey } from './storage';
import type { Invitation } from './types';

/** Compact, serializable catalog data for the native stationery picker. */
export function mobileDesignCatalogEntry(design: Design) {
  const { background, ink, accent, motif, border, borderColor } = design.card;
  return {
    slug: design.slug,
    name: design.name,
    category: design.category,
    blurb: design.blurb,
    newTemplate: Boolean(design.newTemplate),
    card: { background, ink, accent, motif, border, borderColor },
    envelope: defaultEnvelope(design),
    heading: design.heading,
    body: design.body,
    cardLayout: design.cardLayout ?? 'classic',
    layers: sampleLayers(design).map(({ name, text, font, x, y, width, size, align, weight, italic, uppercase, tracking, lineHeight }) =>
      ({ name, text, font, x, y, width, size, align, weight, italic, uppercase, tracking, lineHeight })),
    backdrop: { pattern: design.backdrop.pattern, color1: design.backdrop.color1, color2: design.backdrop.color2 },
  };
}

export function mobileInvitationDesign(invitation: Invitation) {
  const canPreview = (reference: string | null | undefined) => Boolean(reference && (
    objectKey(reference) || (reference.length <= Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 40 &&
      /^data:image\/(jpeg|png|webp|gif|avif);base64,/i.test(reference))
  ));
  return {
    revision: mobileDesignRevision(invitation),
    designSlug: invitation.designSlug,
    // Artwork is fetched separately from an authenticated, invitation-scoped route.
    card: { ...invitation.card, photo: null, portrait: null },
    envelope: resolveEnvelope(invitation.envelope ?? defaultEnvelope(getDesign(invitation.designSlug)), invitation.designSlug),
    backdrop: invitation.backdrop ? { ...invitation.backdrop, image: null } : invitation.backdrop,
    hasPhoto: Boolean(invitation.card.photo),
    hasPortrait: Boolean(invitation.card.portrait),
    previewAssets: { photo: canPreview(invitation.card.photo), portrait: canPreview(invitation.card.portrait),
      backdrop: canPreview(invitation.backdrop?.image) },
    hasBackdropImage: Boolean(invitation.backdrop?.image),
  };
}

/** Detect concurrent artwork edits without exposing the artwork or asset URLs. */
export function mobileDesignRevision(invitation: Invitation) {
  return createHash('sha256').update(JSON.stringify({
    designSlug: invitation.designSlug, card: invitation.card,
    envelope: invitation.envelope, backdrop: invitation.backdrop,
  })).digest('hex');
}

/** Apply the same design composition as the web editor while retaining the
 * host's copy, custom layers, photos and envelope preferences. */
export function applyMobileDesign(invitation: Invitation, design: Design) {
  if (invitation.designSlug === design.slug) return;
  const card = invitation.card;
  const envelope = resolveEnvelope(invitation.envelope ?? defaultEnvelope(getDesign(invitation.designSlug)), invitation.designSlug);
  const backdrop = invitation.backdrop;
  const existingNames = new Set(card.layers.map((layer) => layer.name));
  const standardNames = new Set(['Eyebrow', 'Hosts', 'Occasion', 'Date', 'Time', 'Venue', 'Address', 'Note']);
  invitation.designSlug = design.slug;
  invitation.card = {
    ...defaultCard(design),
    photo: card.photo,
    photoOpacity: card.photoOpacity,
    portrait: card.portrait,
    ...(card.portrait ? {
      portraitShape: card.portraitShape ?? design.card.portrait.shape,
      portraitSize: card.portraitSize ?? design.card.portrait.size,
    } : {}),
    portraitX: card.portraitX,
    portraitY: card.portraitY,
    layers: layersForDesign(design, card.layers).map((layer) => {
      if (!standardNames.has(layer.name)) return layer;
      return {
        ...layer,
        ...(!existingNames.has(layer.name) ? { text: '', visible: false } : {}),
        color: design.card.ink,
        font: layer.name === 'Hosts' || layer.name === 'Venue' ? design.heading : design.body,
      };
    }),
  };
  invitation.envelope = {
    ...defaultEnvelope(design),
    enabled: envelope.enabled,
    returnAddress: envelope.returnAddress,
    showSealInitial: envelope.showSealInitial,
  };
  // An uploaded backdrop is personal content. Keep it when changing stationery.
  invitation.backdrop = backdrop?.image ? backdrop : defaultBackdrop(design);
}
import { createHash } from 'node:crypto';
