import {
  LETTER_GUEST_LIMIT,
  NOTE_GUEST_LIMIT,
  PLAN_CAPS,
  PLAN_LABELS,
  PLAN_TEXT_ALLOWANCE,
  planPrice,
  type PlanKey,
} from './plan-caps';

export type Plan = {
  key: PlanKey;
  name: string;
  /** Invitations an account on this plan may hold; the server reads the same number. */
  cap: number;
  amount: string;
  cadence: string;
  blurb: string;
  features: string[];
  cta: string;
  audience: string;
};

/**
 * The published price list. The amount is built from the same cents the
 * checkout charges, and the capacity each tier names is the one the create
 * route enforces (lib/plan-caps.ts), so neither number can drift from the build.
 */
export const PLANS: Plan[] = [
  {
    key: 'note',
    name: PLAN_LABELS.note,
    cap: PLAN_CAPS.note,
    amount: planPrice('note'),
    cadence: 'Free',
    audience: 'Small gathering',
    blurb: 'One invitation, from design to replies.',
    features: [
      '1 invitation at a time',
      'All invitation designs',
      `Up to ${NOTE_GUEST_LIMIT} guests`,
      'Envelope, liner and stamp',
      'Shared RSVP link',
      'Guest list, reply table and CSV export',
    ],
    cta: 'Start free',
  },
  {
    key: 'letter',
    name: PLAN_LABELS.letter,
    cap: PLAN_CAPS.letter,
    amount: planPrice('letter'),
    cadence: 'per account',
    audience: 'Larger event',
    blurb: 'For a wedding, or a party with a list.',
    features: [
      '3 invitations at a time',
      `Up to ${LETTER_GUEST_LIMIT} guests`,
      'Everything in Note, plus the seating plan',
      'Publish public or private Event Pages',
      `Text updates to guests — ${PLAN_TEXT_ALLOWANCE.letter} texts a month (currently unavailable)`,
      'Room for the next event before the last is over',
    ],
    cta: 'Choose Letter',
  },
  {
    key: 'suite',
    name: PLAN_LABELS.suite,
    cap: PLAN_CAPS.suite,
    amount: planPrice('suite'),
    cadence: 'per account',
    audience: 'Frequent hosts',
    blurb: 'For someone who hosts all year.',
    features: [
      '10 invitations at a time',
      'No guest limit',
      `Text updates to guests — ${PLAN_TEXT_ALLOWANCE.suite} texts a month (currently unavailable)`,
      'Everything in Letter',
      'Gatherly Moments shared guest camera and private album',
      'Room for a whole season of events',
    ],
    cta: 'Choose Suite',
  },
];
