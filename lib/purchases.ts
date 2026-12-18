import { forgetUser } from './auth';
import type { PaidCheckout } from './billing';
import { findCheckoutIntent, matchesPayment, releaseCheckoutIntent, type BayadGatePaidCheckout } from './checkout-intents';
import { getPool } from './db';
import { planRank } from './plan-caps';

/**
 * What happened to a delivery.
 *
 * - `upgraded`  — first delivery of a payment that raised the plan
 * - `recorded`  — first delivery of a payment the account already covers
 * - `duplicate` — Polar retried an order that is already in `purchases`
 * - `unmatched` — no matching reservation or the receipt belongs to a different payment
 * - `unknown-user` — the account is gone, so no receipt is kept
 */
export type PurchaseOutcome = 'upgraded' | 'recorded' | 'duplicate' | 'unmatched' | 'unknown-user';

export async function hasPolarReceipt(userId: string, checkoutId: string): Promise<boolean> {
  const result = await getPool().query(
    `select 1 from purchases where provider = 'polar' and user_id = $1 and external_id = $2`,
    [userId, checkoutId],
  );
  return result.rowCount === 1;
}

export async function hasBayadGateReceipt(userId: string, intentId: string): Promise<boolean> {
  const result = await getPool().query(
    `select 1 from purchases where provider = 'bayadgate' and user_id = $1 and checkout_intent_id = $2`,
    [userId, intentId],
  );
  return result.rowCount === 1;
}
export async function hasBayadGateIntentReceipt(intentId: string, amount: number): Promise<boolean> {
  const result = await getPool().query(
    `select 1 from purchases where provider = 'bayadgate' and checkout_intent_id = $1 and amount = $2 and currency = 'PHP'`, [intentId, amount],
  );
  return result.rowCount === 1;
}

/**
 * Writes the payment and raises the account's plan in one transaction.
 *
 * The account is read and locked first: a delivery for an account that no
 * longer exists must not leave a receipt pointing at nothing. The Polar checkout
 * UUID is unique, so repeat deliveries return `duplicate` instead of upgrading twice, and the plan only moves up, so a late delivery can never
 * undo a larger plan bought since.
 */
export async function recordPurchase(purchase: PaidCheckout | BayadGatePaidCheckout): Promise<PurchaseOutcome> {
  const provider = 'provider' in purchase ? purchase.provider : 'polar';
  const client = await getPool().connect();
  try {
    await client.query('begin');

    const { rows } = await client.query<{ plan: string }>(
      'select plan from users where id = $1 for update',
      [purchase.userId],
    );
    if (!rows[0]) {
      await client.query('rollback');
      return 'unknown-user';
    }

    const prior = await client.query<{ user_id: string; plan: string; amount: number; currency: string; provider: string }>(
      `select user_id, plan, amount, currency, provider from purchases where external_id = $1`,
      [purchase.transactionId],
    );
    const receipt = prior.rows[0];
    if (receipt) {
      await client.query('rollback');
      return receipt.user_id === purchase.userId && receipt.plan === purchase.plan &&
        receipt.amount === purchase.amount && receipt.currency === purchase.currency && receipt.provider === provider
        ? 'duplicate' : 'unmatched';
    }

    const intent = await findCheckoutIntent(purchase.userId, client);
    if (!intent || !matchesPayment(intent, purchase)) {
      await client.query('rollback');
      return 'unmatched';
    }

    const inserted = await client.query(
      `insert into purchases (id, user_id, plan, amount, currency, provider, external_id, checkout_intent_id)
       values ($1, $2, $3, $4, $5, $7, $6, $8)
       on conflict (external_id) do nothing
       returning id`,
      [
        `pur_${purchase.transactionId}`,
        purchase.userId,
        purchase.plan,
        purchase.amount,
        purchase.currency,
        purchase.transactionId,
        provider,
        'provider' in purchase ? purchase.intentId : null,
      ],
    );
    if (!inserted.rowCount) {
      await client.query('rollback');
      return 'unmatched';
    }

    await releaseCheckoutIntent(intent, client);
    if (planRank(rows[0].plan) >= planRank(purchase.plan)) {
      await client.query('commit');
      return 'recorded';
    }

    await client.query('update users set plan = $2 where id = $1', [purchase.userId, purchase.plan]);
    await client.query('commit');
    // The session read cached the old plan; without this the next checkout
    // request would still see room to buy the plan just paid for.
    forgetUser(purchase.userId);
    return 'upgraded';
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
