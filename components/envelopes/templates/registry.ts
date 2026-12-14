import { lazy, type ComponentType } from 'react';
import type { EnvelopeTemplateId } from '@/lib/types';
import type { EnvelopeTemplateProps } from './types';

const named = (load: () => Promise<unknown>, key: string) =>
  lazy(() => load().then((loaded) => ({ default: (loaded as Record<string, ComponentType<EnvelopeTemplateProps>>)[key] })));
const botanical = lazy(() => import('./BotanicalRomance'));
const distinct = (key: string) => named(() => import('./DistinctEnvelopeTemplates'), key);
const occasion = (key: string) => named(() => import('./OccasionEnvelopeTemplates'), key);
const cute = (key: string) => named(() => import('./CuteEnvelopeTemplates'), key);
const signature = (key: string) => named(() => import('./SignatureEnvelopeTemplates'), key);

/**
 * Template-specific envelope construction lives behind this registry.
 * Adding a renderer here leaves the shared EnvelopeCard stage and legacy forms
 * unchanged, so gallery, editor, and guest views continue to use one renderer.
 */
const ENVELOPE_TEMPLATES: Partial<Record<EnvelopeTemplateId, ComponentType<EnvelopeTemplateProps>>> = {
  'opera-gatefold': distinct('OperaGatefold'),
  'vellum-belly-band': distinct('VellumBellyBand'),
  'square-mailer': distinct('SquareMailer'),
  'saltwater-folio': distinct('SaltwaterFolio'),
  'picture-house': distinct('PictureHouse'),
  'satin-ribbon-keepsake': distinct('SatinRibbonKeepsake'),
  'botanical-banquet': distinct('BotanicalBanquet'),
  'citrus-postcard-picnic': distinct('CitrusPostcardPicnic'),
  'moonrise-correspondence': distinct('MoonriseCorrespondence'),
  'botanical-romance': botanical,
  'halloween-window': occasion('HalloweenWindow'),
  'lunar-red-packet': occasion('LunarRedPacket'),
  'diwali-lantern': occasion('DiwaliLantern'),
  'eid-accordion': occasion('EidAccordion'),
  'diploma-scroll': occasion('DiplomaScroll'),
  'spring-petal-fold': occasion('SpringPetalFold'),
  'bunny-post': cute('BunnyPost'),
  'picnic-pocket': cute('PicnicPocket'),
  'party-pop-carton': cute('PartyPopCarton'),
  'little-sprout-packet': cute('LittleSproutPacket'),
  'star-mail': cute('StarMail'),
  'heirloom-folio': signature('HeirloomFolio'),
  'silk-veil': signature('SilkVeil'),
  'grand-affair': signature('GrandAffair'),
  'secret-garden': signature('SecretGarden'),
  'postmark-letter': signature('PostmarkLetter'),
  'sculpture-lock': signature('SculptureLock'),
  'celestial-aperture': signature('CelestialAperture'),
  'wonderland-theatre': signature('WonderlandTheatre'),
  'origami-star': signature('OrigamiStar'),
  'epoque-lace': signature('EpoqueLace'),
};

const TEMPLATE_CLASSES: Partial<Record<EnvelopeTemplateId, string>> = {
  'opera-gatefold': 'operaEnvelope',
  'vellum-belly-band': 'vellumEnvelope',
  'square-mailer': 'squareMailerEnvelope',
  'saltwater-folio': 'saltwaterEnvelope',
  'picture-house': 'pictureHouseEnvelope',
  'satin-ribbon-keepsake': 'satinEnvelope',
  'botanical-banquet': 'banquetEnvelope',
  'citrus-postcard-picnic': 'citrusEnvelope',
  'moonrise-correspondence': 'moonriseEnvelope',
  'botanical-romance': 'botanicalEnvelope',
  'halloween-window': 'halloweenEnvelope',
  'lunar-red-packet': 'redPacketEnvelope',
  'diwali-lantern': 'diwaliEnvelope',
  'eid-accordion': 'eidEnvelope',
  'diploma-scroll': 'diplomaEnvelope',
  'spring-petal-fold': 'springEnvelope',
  'bunny-post': 'bunnyEnvelope',
  'picnic-pocket': 'picnicEnvelope',
  'party-pop-carton': 'partyBoxEnvelope',
  'little-sprout-packet': 'sproutEnvelope',
  'star-mail': 'starMailEnvelope',
  'heirloom-folio': 'heirloomEnvelope',
  'silk-veil': 'silkVeilEnvelope',
  'grand-affair': 'grandAffairEnvelope',
  'secret-garden': 'secretGardenEnvelope',
  'postmark-letter': 'postmarkLetterEnvelope',
  'sculpture-lock': 'sculptureLockEnvelope',
  'celestial-aperture': 'celestialEnvelope',
  'wonderland-theatre': 'wonderlandEnvelope',
  'origami-star': 'origamiEnvelope',
  'epoque-lace': 'epoqueEnvelope',
};

export function getEnvelopeTemplate(id?: EnvelopeTemplateId) {
  return id ? ENVELOPE_TEMPLATES[id] : undefined;
}

export function getEnvelopeTemplateClass(id?: EnvelopeTemplateId) {
  return id ? TEMPLATE_CLASSES[id] : undefined;
}

