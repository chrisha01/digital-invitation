import { smsAllowed, textsOnPlan } from './plan-caps';
import { reserveTexts, textsSentThisMonth, type TextReservation } from './store';

export type TextAllowance = {
  /** false when the plan has no texting at all */
  allowed: boolean;
  /** texts the plan grants in a calendar month */
  limit: number;
  /** successful texts already sent this month */
  used: number;
  remaining: number;
};

/**
 * What an account may still text this month.
 *
 * The texts route and the reminder sender both read this before calling the
 * provider, so the two ways a message can leave the app share one ceiling. The
 * count comes from the owner's stored invitations, not from the caller, and a
 * missing owner or a plan with no texting returns `allowed: false` rather than
 * an unlimited allowance.
 */
export async function textAllowance(
  ownerId: string | null | undefined,
  plan: string | null | undefined,
): Promise<TextAllowance> {
  const limit = textsOnPlan(plan);
  if (!ownerId || !smsAllowed(plan)) {
    return { allowed: false, limit, used: 0, remaining: 0 };
  }

  const used = await textsSentThisMonth(ownerId);
  return { allowed: true, limit, used, remaining: Math.max(0, limit - used) };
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
    return { ok: false, id: null, limit, used: 0, remaining: 0 };
  }
  return reserveTexts(ownerId, texts, limit);
}
