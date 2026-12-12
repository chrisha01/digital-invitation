import type { EnvelopeAnimation } from './types';

export type EnvelopeAnimationProfile = {
  id: EnvelopeAnimation;
  label: string;
  blurb: string;
  /** Milliseconds the flap takes to finish opening. */
  flapMs: number;
  /** Milliseconds after the tap when the card starts to rise. */
  peekAt: number;
  /** Milliseconds after the tap when the envelope hands over to the card. */
  cardAt: number;
  /** Milliseconds after the tap when the empty envelope has fully left. */
  doneAt: number;
};

/**
 * The four opening sequences. CSS reads the same ids from `data-animation`;
 * keep the durations here and in `app/globals.css` in step.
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
];

export function envelopeAnimation(id?: EnvelopeAnimation | null): EnvelopeAnimationProfile {
  return ENVELOPE_ANIMATIONS.find((animation) => animation.id === id) ?? ENVELOPE_ANIMATIONS[0];
}
