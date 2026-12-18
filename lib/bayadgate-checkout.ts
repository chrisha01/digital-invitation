import { boundCheckout, polarConfig, polarFetch, type PaidPlan } from './billing';
import { attachBayadGateUrl, findCheckoutIntent, reserveBayadGateIntent, samePolarConfig, type CheckoutIntent } from './checkout-intents';
import { hasBayadGateReceipt, recordPurchase, type PurchaseOutcome } from './purchases';
import { isPolarCheckoutId } from './polar-ids';
import { PLAN_PRICES } from './plan-caps';
import { bayadGateAmount, bayadGateAppOrigin, bayadGateCheckoutConfigured, bayadGateConfig, bayadGatePost,
  boundBayadGateUrl, inspectBayadGate, paidBayadGateCheckout, safeStoredBayadGateUrl, type BayadGateConfig } from './bayadgate';

const waiting = { status: 409, error: 'An upgrade is already in progress. Check Account before paying again.' } as const;
const unavailable = { status: 503, error: 'Payments are temporarily unavailable.' } as const;
const uncertain = { status: 502, error: 'We could not confirm checkout. Check Account before paying again.' } as const;

async function fulfill(config: BayadGateConfig, intent: CheckoutIntent): Promise<PurchaseOutcome | null> {
  const paid = paidBayadGateCheckout(intent, config);
  if (!paid) return null;
  const outcome = await recordPurchase(paid);
  return outcome === 'unknown-user' || outcome === 'unmatched' ? null : outcome;
}

// A legacy Polar reservation can be replaced only after Polar confirms its
// bound session is terminal. Unknown or still-payable sessions stay reserved.
async function terminalPolarIntent(intent: CheckoutIntent): Promise<boolean> {
  const config = polarConfig();
  if (!config || !samePolarConfig(intent, config) || !isPolarCheckoutId(intent.checkoutId)) return false;
  const response = await polarFetch(config, `/checkouts/${intent.checkoutId}`);
  if (response.status !== 200) return false;
  const session = boundCheckout(await response.json(), config, intent);
  return session?.status === 'failed' || session?.status === 'expired';
}

export async function startBayadGateCheckout(config: BayadGateConfig, user: { id: string }, plan: PaidPlan) {
  const origin = bayadGateAppOrigin(config);
  if (!origin || !bayadGateCheckoutConfigured()) return unavailable;
  let posted = false;
  try {
    const existing = await findCheckoutIntent(user.id);
    const status = existing ? await inspectBayadGate(config, existing) : null;
    const terminal = status === 'FAILED' || status === 'EXPIRED' || status === 'REJECTED' ||
      (existing?.provider === 'polar' && await terminalPolarIntent(existing));
    if (existing && status === 'SUCCESS') {
      await fulfill(config, existing);
      return waiting;
    }
    if (existing && !terminal) {
      const url = status === 'PENDING' && existing.checkoutUrl && existing.amount
        ? safeStoredBayadGateUrl(existing.checkoutUrl, config, existing.amount, existing.id) : null;
      if (!url || existing.plan !== plan || existing.amount !== PLAN_PRICES[plan]) return waiting;
      const current = await findCheckoutIntent(user.id);
      return current?.id === existing.id ? { status: 200, url } as const : waiting;
    }
    const reservation = await reserveBayadGateIntent(user.id, plan, config.environment, config.merchantId,
      terminal && existing ? existing.id : null);
    if (!reservation) return { status: 409, error: 'This plan is not an upgrade for your account.' } as const;
    if (!reservation.reserved) return waiting;
    const intent = reservation.intent;
    if (!intent.amount) return uncertain;
    posted = true;
    const reply = await bayadGatePost(config, 'checkout', {
      merchant_id: config.merchantId, order_id: intent.id, amount: bayadGateAmount(intent.amount), currency: 'PHP',
      redirect_url: `${origin}/app/account?paid=1&bayadgate_intent=${intent.id}`,
    });
    // Explicit documented validation errors cannot have created a checkout.
    // Duplicate IDs, timeouts and other ambiguous replies stay reserved.
    if (reply?.status === 'error' && typeof reply.message === 'string' &&
        /^(Missing parameters|Invalid Merchant|Signature mismatch|Invalid amount|Amount too small|Unsupported currency|Invalid order_id|redirect_url must be an http\(s\) URL)/.test(reply.message)) {
      const { releaseCheckoutIntent } = await import('./checkout-intents');
      await releaseCheckoutIntent(intent);
      return { status: 502, error: 'BayadGate rejected checkout. No payment was started.' } as const;
    }
    const url = boundBayadGateUrl(reply, config, intent.amount, intent.id);
    if (!url || !(await attachBayadGateUrl(intent, url))) return uncertain;
    // Older responses may omit livemode. Verify the order using the configured
    // key before exposing the link, and retain the link if lookup is delayed.
    if (reply?.livemode === undefined && await inspectBayadGate(config, intent) !== 'PENDING') return uncertain;
    return { status: 200, url } as const;
  } catch {
    console.error(posted ? 'BayadGate checkout creation unresolved' : 'BayadGate checkout verification unavailable');
    return posted ? uncertain : unavailable;
  }
}

export async function accountBayadGateCheckoutStatus(userId: string) {
  const intent = await findCheckoutIntent(userId);
  if (!intent || intent.provider !== 'bayadgate') return null;
  const config = bayadGateConfig();
  const status = config ? await inspectBayadGate(config, intent).catch(() => null) : null;
  if (status === 'SUCCESS' && config) {
    await fulfill(config, intent);
    return null;
  }
  if (status === 'FAILED' || status === 'EXPIRED' || status === 'REJECTED') return null;
  return { plan: intent.plan, resumable: status === 'PENDING' && !!config && !!intent.amount &&
    !!intent.checkoutUrl && !!safeStoredBayadGateUrl(intent.checkoutUrl, config, intent.amount, intent.id) };
}

// Redirect parameters never establish payment. Only a bound provider lookup does.
export async function confirmBayadGateCheckoutReturn(intentId: unknown, userId: string): Promise<PurchaseOutcome | null> {
  if (!isPolarCheckoutId(intentId)) return null;
  const id = intentId.toLowerCase();
  try {
    if (await hasBayadGateReceipt(userId, id)) return 'duplicate';
    const config = bayadGateConfig();
    const intent = await findCheckoutIntent(userId);
    if (!config || !intent || intent.id !== id) return await hasBayadGateReceipt(userId, id) ? 'duplicate' : null;
    if (await inspectBayadGate(config, intent) !== 'SUCCESS') return null;
    return await fulfill(config, intent);
  } catch {
    console.error('BayadGate checkout return could not be verified');
    return null;
  }
}
