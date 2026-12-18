/**
 * What a plan lets an account hold.
 *
 * Kept apart from lib/plans.ts, which is the price list and imports the whole
 * design catalogue to count it. Server code that enforces a cap only needs this
 * file, so a create route does not pull 41 designs into its bundle.
 */
export type PlanKey = 'note' | 'letter' | 'suite';

export const PLAN_KEYS = ['note', 'letter', 'suite'] as const;

/** Invitations an account on this plan may hold. The database stores the key only. */
export const PLAN_CAPS: Record<PlanKey, number> = {
  note: 1,
  letter: 3,
  suite: 10,
};

/**
 * Guest-facing limits per plan.
 *
 * Note and Letter cap the guest list; Suite has no ceiling. Every route that
 * adds a guest reads guestsOnPlan, so the browser and the server agree on a
 * plan's limit. Every plan includes the full invitation design catalog.
 */
export const NOTE_GUEST_LIMIT = 20;
export const LETTER_GUEST_LIMIT = 80;

/** Guests one invitation may hold on this plan. */
export function guestsOnPlan(value: string | null | undefined): number {
  const key = planKey(value);
  if (key === 'note') return NOTE_GUEST_LIMIT;
  if (key === 'letter') return LETTER_GUEST_LIMIT;
  return Number.POSITIVE_INFINITY;
}

/** Whether a guest list of this length still fits the plan. */
export function withinGuestLimit(value: string | null | undefined, count: number): boolean {
  return count <= guestsOnPlan(value);
}

/**
 * Whether the plan opens the seating plan. Note lists guests; Letter and Suite
 * seat them. The seating routes and the links that point at them read this, so
 * a hidden button and a refused request cannot disagree about where the line is.
 */

export function seatingAllowed(value: string | null | undefined): boolean {
  return planKey(value) !== 'note';
}

/** Whether the plan includes the Gatherly Moments shared event camera. */
export function momentsAllowed(value: string | null | undefined): boolean {
  return planKey(value) === 'suite';
}

/** Event Pages are available on Letter and Suite. */
export function eventPagesAllowed(value: string | null | undefined): boolean {
  return planKey(value) !== 'note';
}

/**
 * Texts an account may send each calendar month, one per guest per message.
 *
 * Note has no texting at all. Letter and Suite buy an allowance rather than an
 * open line: the app holds Twilio credentials, so without a ceiling any paid
 * account could use it as a free bulk-SMS gateway, and a compromised login
 * could spend the owner's Twilio balance. The texts and reminder routes read
 * these numbers and count each successful guest message against them.
 */
export const PLAN_TEXT_ALLOWANCE: Record<PlanKey, number> = {
  note: 0,
  letter: 100,
  suite: 500,
};

/** Whether the plan opens text messaging at all. */
export function smsAllowed(value: string | null | undefined): boolean {
  return PLAN_TEXT_ALLOWANCE[planKey(value)] > 0;
}

/** Texts a plan may send in a month; 0 when the plan has none. */
export function textsOnPlan(value: string | null | undefined): number {
  return PLAN_TEXT_ALLOWANCE[planKey(value)];
}

/**
 * Price-list lines only a paid plan opens, as patterns rather than whole
 * strings: the copy adds punctuation and a count around them ("Text updates
 * to guests — 100 texts a month"). Only gated features belong here — a badge on something every
 * plan gets would advertise a limit the build does not enforce.
 */
const PREMIUM_FEATURES: RegExp[] = [/seating plan/, /text updates/, /moments/];

/** Whether this feature label names a premium-only one. */
export function isPremiumFeature(label: string): boolean {
  const text = label.toLowerCase();
  return PREMIUM_FEATURES.some((feature) => feature.test(text));
}

/** How the plan is written for a badge or an error message. */
export const PLAN_LABELS: Record<PlanKey, string> = {
  note: 'Note',
  letter: 'Letter',
  suite: 'Suite',
};

/**
 * A plan key read from the database. Anything unrecognised (an old row, a
 * missing column, a typo) falls back to the smallest plan, so the gate fails
 * closed rather than handing out an unlimited account.
 */
export function planKey(value: string | null | undefined): PlanKey {
  return PLAN_KEYS.includes(value as PlanKey) ? (value as PlanKey) : 'note';
}

/** The invitation cap this account's plan carries. */
export function planCap(value: string | null | undefined): number {
  return PLAN_CAPS[planKey(value)];
}

/**
 * What a plan costs, in cents.
 *
 * PHP prices in centavos, shared by the price list and checkout.
 */
export const PLAN_PRICES: Record<PlanKey, number> = {
  note: 0,
  letter: 69_500,
  suite: 159_800,
};

export const PLAN_PRICES_CONFIRMED = Number.isSafeInteger(PLAN_PRICES.letter) &&
  Number.isSafeInteger(PLAN_PRICES.suite) && PLAN_PRICES.letter > 0 && PLAN_PRICES.suite > PLAN_PRICES.letter;

/** The currency used for new plan purchases. Amounts are in centavos. */
export const PLAN_CURRENCY = 'PHP';

/** Position in the plan list. A purchase may only move an account up it. */
export function planRank(value: string | null | undefined): number {
  return PLAN_KEYS.indexOf(planKey(value));
}

/** Display whole pesos without decimals and centavos when needed. */
export function money(cents: number): string {
  return `₱${(cents / 100).toLocaleString('en-PH', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function planPrice(plan: PlanKey): string {
  return plan !== 'note' && !PLAN_PRICES_CONFIRMED ? 'Price pending' : money(PLAN_PRICES[plan]);
}

/** The paid plans above this one: exactly what the account may buy. */
export function paidPlansAbove(value: string | null | undefined): PlanKey[] {
  const from = planRank(value);
  return PLAN_KEYS.filter((key) => key !== 'note' && planRank(key) > from);
}
