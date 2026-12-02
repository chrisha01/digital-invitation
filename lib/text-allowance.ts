import { smsAllowed, textsOnPlan } from './plan-caps';
import { sendText, type SmsSetup } from './sms';
import { reserveTexts, settleTextSlot, textUsageThisMonth, type TextReservation } from './store';

export type TextAllowance = {
  /** false when the plan has no texting at all */
  allowed: boolean;
  /** texts the plan grants in a calendar month */
  limit: number;
  /** Accepted, unresolved or currently reserved text slots this UTC month. */
  used: number;
  remaining: number;
  cutoverHold: boolean;
};

/**
 * What an account may still text this month.
 *
 * The texts route and the reminder sender both read this before calling the
 * provider, so the two ways a message can leave the app share one ceiling. The
 * count comes from the owner's quota ledger, not from the caller, and a
 * missing owner or a plan with no texting returns `allowed: false` rather than
 * an unlimited allowance.
 */
export async function textAllowance(
  ownerId: string | null | undefined,
  plan: string | null | undefined,
): Promise<TextAllowance> {
  const limit = textsOnPlan(plan);
  if (!ownerId || !smsAllowed(plan)) {
    return { allowed: false, limit, used: 0, remaining: 0, cutoverHold: false };
  }

  const { used, cutoverHold } = await textUsageThisMonth(ownerId);
  return { allowed: true, limit, used, remaining: cutoverHold ? 0 : Math.max(0, limit - used), cutoverHold };
}

/**
 * Claims texts against the allowance, atomically, before a send starts.
 *
 * Both the blast route and the reminder sender go through here rather than
 * checking `remaining` and sending afterwards: the check and the claim are one
 * transaction on the account row, so concurrent sends cannot both pass a
 * ceiling neither would pass alone.
 */
export async function reserveTextAllowance(
  ownerId: string | null | undefined,
  plan: string | null | undefined,
  texts: number,
): Promise<TextReservation> {
  const limit = textsOnPlan(plan);
  if (!ownerId || !smsAllowed(plan)) {
    return { ok: false, id: null, limit, used: 0, remaining: 0, reason: 'allowance' };
  }
  return reserveTexts(ownerId, texts, limit);
}

export const SMS_DISABLED_MESSAGE = 'Texting is currently unavailable. Use email or share an RSVP link instead.';
export const SMS_CUTOVER_MESSAGE = 'Texting for existing accounts is paused until the next calendar month (UTC).';

/** Persist the provider result before attempting any further sends or writing history. */
export async function dispatchReservedText(
  id: string, slot: number, setup: SmsSetup, to: string, body: string,
) {
  const result = await sendText(setup, to, body);
  await settleTextSlot(id, slot, result);
  return result;
}
