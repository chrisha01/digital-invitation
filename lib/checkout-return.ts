import { forgetUser } from './auth';
import { fetchOrderForCheckout, polarConfig } from './billing';
import { findCheckoutIntent, samePolarConfig } from './checkout-intents';
import { isPolarCheckoutId } from './polar-ids';
import { hasPolarReceipt, recordPurchase, type PurchaseOutcome } from './purchases';

/** A redirect proves nothing: use a local receipt or fetch a paid order from Polar. */
export async function confirmCheckoutReturn(
  checkoutId: unknown,
  userId: string,
): Promise<PurchaseOutcome | null> {
  if (!isPolarCheckoutId(checkoutId)) return null;
  const id = checkoutId.toLowerCase();
  try {
    if (await hasPolarReceipt(userId, id)) return 'duplicate';
    const config = polarConfig();
    if (!config) return null;
    const intent = await findCheckoutIntent(userId);
    if (!intent || !samePolarConfig(intent, config) || (intent.checkoutId && intent.checkoutId !== id)) {
      // The webhook may have committed between the receipt and intent reads.
      return await hasPolarReceipt(userId, id) ? 'duplicate' : null;
    }
    const paid = await fetchOrderForCheckout(config, id);
    if (!paid || paid.userId !== userId || paid.intentId !== intent.id) return null;
    const outcome = await recordPurchase(paid);
    if (outcome === 'unknown-user' || outcome === 'unmatched') return null;
    forgetUser(userId);
    return outcome;
  } catch {
    console.error('Polar checkout return could not be verified');
    return null;
  }
}
