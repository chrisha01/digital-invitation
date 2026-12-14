import type { EnvelopeAnimation } from './types';

export type EnvelopeAnimationProfile = {
  id: EnvelopeAnimation;
  label: string;
  blurb: string;
  /** Milliseconds the flap takes to finish opening. */
  flapMs: number;
  /** Optional pause before the flap responds, used after a seal release. */
  flapDelayMs?: number;
  /** Independent template panels that open before the cover. */
  panelMs?: number;
  panelDelayMs?: number;
  pocketMs?: number;
  pocketDelayMs?: number;
  /** Milliseconds after the tap when the card starts to rise. */
  peekAt: number;
  /** Milliseconds after the tap when the envelope hands over to the card. */
  cardAt: number;
  /** Milliseconds after the tap when the empty envelope has fully left. */
  doneAt: number;
  /** This template continues straight into the guest page after its card reveal. */
  fullPageOnReveal?: boolean;
};

/**
 * Opening profiles also drive the guest-view stage handoff. Template CSS reads
 * timing variables from the selected profile to keep the choreography aligned.
 */
export const ENVELOPE_ANIMATIONS: EnvelopeAnimationProfile[] = [
  {
    id: 'classic',
    label: 'Classic',
    blurb: 'The flap peels back, then the card rises out of the pocket.',
    flapMs: 900,
    peekAt: 620,
    cardAt: 1850,
    doneAt: 2420,
  },
  {
    id: 'quick',
    label: 'Quick open',
    blurb: 'Brisk and unfussy — the flap lifts and the card is out in a breath.',
    flapMs: 520,
    peekAt: 340,
    cardAt: 1100,
    doneAt: 1560,
  },
  {
    id: 'slow',
    label: 'Slow reveal',
    blurb: 'A long, unhurried peel before the card is drawn out.',
    flapMs: 1400,
    peekAt: 900,
    cardAt: 2650,
    doneAt: 3300,
  },
  {
    id: 'wide',
    label: 'Wide open',
    blurb: 'The flap folds far back, showing the liner, as the card lifts high.',
    flapMs: 1000,
    peekAt: 660,
    cardAt: 2020,
    doneAt: 2620,
  },
  {
    id: 'gatefold',
    label: 'Gatefold reveal',
    blurb: 'Twin doors swing wide, then the invitation rises from the center.',
    flapMs: 760,
    peekAt: 600,
    cardAt: 1460,
    doneAt: 2040,
  },
  {
    id: 'band',
    label: 'Band release',
    blurb: 'A paper band slips away before the invitation lifts into view.',
    flapMs: 560,
    peekAt: 420,
    cardAt: 1120,
    doneAt: 1660,
  },
  {
    id: 'pop',
    label: 'Pocket lift',
    blurb: 'A compact mailer opens and the card springs gently into place.',
    flapMs: 540,
    peekAt: 360,
    cardAt: 1080,
    doneAt: 1540,
  },
  {
    id: 'folio',
    label: 'Folio turn',
    blurb: 'A book-like cover swings open on its spine before the card rises.',
    flapMs: 820,
    peekAt: 620,
    cardAt: 1420,
    doneAt: 1980,
  },
  {
    id: 'slide',
    label: 'Side slip',
    blurb: 'The sleeve glides aside as the invitation slides into view.',
    flapMs: 680,
    peekAt: 500,
    cardAt: 1280,
    doneAt: 1800,
  },
  {
    id: 'untie',
    label: 'Untie the ribbon',
    blurb: 'The bow loosens, its ribbons unfurl, and the card rises from its keepsake wrap.',
    flapMs: 1050,
    peekAt: 1020,
    cardAt: 1900,
    doneAt: 2520,
  },
  {
    id: 'botanical-unfold',
    label: 'Botanical petal unfold',
    blurb: 'The paper seal parts, side folds open like petals, and the cover slips away before the letter unfolds.',
    flapMs: 520,
    flapDelayMs: 760,
    panelMs: 690,
    panelDelayMs: 80,
    pocketMs: 500,
    pocketDelayMs: 380,
    peekAt: 1300,
    cardAt: 1760,
    doneAt: 2420,
    fullPageOnReveal: true,
  },
  {
    id: 'bunny-unfurl',
    label: 'Bunny ears unfold',
    blurb: 'Folded paper ears swing open, then the invitation rises from its soft pocket.',
    flapMs: 440,
    panelMs: 560,
    panelDelayMs: 40,
    pocketMs: 440,
    pocketDelayMs: 170,
    peekAt: 720,
    cardAt: 1370,
    doneAt: 1940,
  },
  {
    id: 'picnic-unpack',
    label: 'Unpack the picnic',
    blurb: 'The gingham wrap opens in two folds before the card lifts like a place setting.',
    flapMs: 460,
    panelMs: 500,
    panelDelayMs: 100,
    pocketMs: 420,
    pocketDelayMs: 260,
    peekAt: 810,
    cardAt: 1460,
    doneAt: 2040,
  },
  {
    id: 'party-pop',
    label: 'Party box pop',
    blurb: 'Four carton flaps spring outward, confetti lifts, and the card follows.',
    flapMs: 360,
    panelMs: 420,
    pocketMs: 350,
    pocketDelayMs: 150,
    peekAt: 560,
    cardAt: 1240,
    doneAt: 1760,
  },
  {
    id: 'seed-sprout',
    label: 'Seed packet bloom',
    blurb: 'The packet opens from the bottom and a little sprout draws in before the card.',
    flapMs: 480,
    flapDelayMs: 120,
    panelMs: 440,
    pocketMs: 500,
    pocketDelayMs: 180,
    peekAt: 900,
    cardAt: 1560,
    doneAt: 2100,
  },
  {
    id: 'starburst-fold',
    label: 'Star folds radiate',
    blurb: 'Five paper points unfold from the center like a wish opening in every direction.',
    flapMs: 480,
    panelMs: 520,
    panelDelayMs: 70,
    pocketMs: 400,
    pocketDelayMs: 220,
    peekAt: 800,
    cardAt: 1450,
    doneAt: 2020,
  },
  { id:'heirloom-turn',label:'Seal lifts, folio turns',blurb:'The wax seal releases, then a cotton-paper cover turns on its bound spine.',flapMs:900,flapDelayMs:280,panelMs:900,panelDelayMs:350,peekAt:1450,cardAt:1880,doneAt:2480 },
  { id:'veil-slip',label:'Silk band slips, veil parts',blurb:'A silk band falls away before the translucent wrap opens from the center.',flapMs:680,panelMs:820,panelDelayMs:420,peekAt:1380,cardAt:1830,doneAt:2380 },
  { id:'grand-open',label:'Keepsake box opens',blurb:'The lid hinges back first; the invitation rises from the velvet-lined base.',flapMs:820,flapDelayMs:180,panelMs:780,panelDelayMs:240,peekAt:1260,cardAt:1770,doneAt:2350 },
  { id:'garden-doors',label:'Garden doors part',blurb:'Engraved gatefold doors open in sequence to reveal the inner garden.',flapMs:950,panelMs:950,panelDelayMs:100,peekAt:1180,cardAt:1760,doneAt:2380 },
  { id:'letter-unfold',label:'Letter unfolds',blurb:'The folded note opens from top and bottom while its postage mark lifts.',flapMs:720,panelMs:720,panelDelayMs:120,peekAt:1080,cardAt:1640,doneAt:2200 },
  { id:'sculpture-release',label:'Paper sculpture unlocks',blurb:'A small lock lifts away, then angular planes separate around the card.',flapMs:420,flapDelayMs:80,panelMs:850,panelDelayMs:300,peekAt:1320,cardAt:1810,doneAt:2360 },
  { id:'celestial-turn',label:'Celestial folio turns',blurb:'A midnight cover rotates outward around its orbital hinge.',flapMs:960,panelMs:960,panelDelayMs:120,peekAt:1220,cardAt:1770,doneAt:2380 },
  { id:'theatre-rise',label:'Theatre curtains rise',blurb:'The paper wings draw aside and the stage valance lifts before the card.',flapMs:640,panelMs:880,panelDelayMs:150,peekAt:1190,cardAt:1720,doneAt:2310 },
  { id:'origami-unfold',label:'Four facets unfold',blurb:'Four folded facets release in sequence from the central lock.',flapMs:520,panelMs:820,panelDelayMs:100,peekAt:1220,cardAt:1750,doneAt:2320 },
  { id:'lace-unveil',label:'Pearl clasp, lace veil',blurb:'A pearl clasp moves aside and a lace overlay glides from the stationery.',flapMs:500,flapDelayMs:80,panelMs:850,panelDelayMs:350,peekAt:1310,cardAt:1800,doneAt:2370 },
];

export function envelopeAnimation(id?: EnvelopeAnimation | null): EnvelopeAnimationProfile {
  return ENVELOPE_ANIMATIONS.find((animation) => animation.id === id) ?? ENVELOPE_ANIMATIONS[0];
}
