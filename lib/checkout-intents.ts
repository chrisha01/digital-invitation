import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { type CheckoutBinding, type PaidCheckout, type PaidPlan, type PolarConfig } from './billing';
import { getPool } from './db';
import { paidPlansAbove, PLAN_PRICES } from './plan-caps';

export type CheckoutIntent = CheckoutBinding & {
  environment: PolarConfig['environment'];
  organizationId: string | null;
  productId: string | null;
  provider: 'polar' | 'bayadgate';
  amount: number | null;
  currency: string | null;
  merchantId: string | null;
  checkoutUrl: string | null;
};
const columns = `id, user_id as "userId", plan, checkout_id as "checkoutId",
  environment, organization_id as "organizationId", product_id as "productId", provider, amount, currency,
  merchant_id as "merchantId", checkout_url as "checkoutUrl"`;

export type BayadGatePaidCheckout = {
  provider: 'bayadgate';
  transactionId: string;
  userId: string;
  plan: PaidPlan;
  amount: number;
  currency: 'PHP';
  intentId: string;
  merchantId: string;
  environment: PolarConfig['environment'];
};

export async function findCheckoutIntent(userId: string, db: PoolClient | ReturnType<typeof getPool> = getPool()) {
  const { rows } = await db.query<CheckoutIntent>(`select ${columns} from checkout_intents where user_id = $1`, [userId]);
  return rows[0] ?? null;
}
export async function findCheckoutIntentById(id: string) {
  const { rows } = await getPool().query<CheckoutIntent>(`select ${columns} from checkout_intents where id = $1`, [id]);
  return rows[0] ?? null;
}
export function samePolarConfig(intent: CheckoutIntent, config: PolarConfig): boolean {
  return intent.provider === 'polar' && intent.environment === config.environment && intent.organizationId === config.organizationId &&
    intent.productId === config.products[intent.plan];
}
export function matchesPayment(intent: CheckoutIntent | null, paid: PaidCheckout | BayadGatePaidCheckout): boolean {
  if (!intent || intent.id !== paid.intentId || (intent.checkoutId && intent.checkoutId !== paid.transactionId) ||
      intent.userId !== paid.userId || intent.plan !== paid.plan || intent.environment !== paid.environment) return false;
  if ('provider' in paid) {
    return intent.provider === 'bayadgate' && intent.merchantId === paid.merchantId &&
      intent.amount === paid.amount && intent.currency === paid.currency && intent.checkoutId === paid.transactionId;
  }
  return intent.provider === 'polar' && intent.organizationId === paid.organizationId && intent.productId === paid.productId;
}

/** Lock the authoritative user's plan, then commit the reservation before any POST. */
export async function reserveCheckoutIntent(userId: string, plan: PaidPlan, config: PolarConfig,
  terminalIntentId: string | null) {
  return reserveIntent(userId, plan, {
    provider: 'polar', environment: config.environment,
    organizationId: config.organizationId, productId: config.products[plan], amount: null, currency: null, merchantId: null,
  }, terminalIntentId);
}

export async function reserveBayadGateIntent(userId: string, plan: PaidPlan,
  environment: PolarConfig['environment'], merchantId: string, terminalIntentId: string | null) {
  return reserveIntent(userId, plan, {
    provider: 'bayadgate', environment, organizationId: null, productId: null,
    amount: PLAN_PRICES[plan], currency: 'PHP', merchantId,
  }, terminalIntentId);
}

async function reserveIntent(userId: string, plan: PaidPlan, binding: {
  provider: 'polar' | 'bayadgate'; environment: PolarConfig['environment'];
  organizationId: string | null; productId: string | null; amount: number | null; currency: string | null; merchantId: string | null;
}, terminalIntentId: string | null) {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const { rows } = await client.query<{ plan: string }>('select plan from users where id = $1 for update', [userId]);
    if (!rows[0] || !paidPlansAbove(rows[0].plan).includes(plan)) {
      await client.query('rollback');
      return null;
    }
    const existing = await findCheckoutIntent(userId, client);
    if (existing && existing.id !== terminalIntentId) {
      await client.query('commit');
      return { intent: existing, reserved: false } as const;
    }
    if (existing) await releaseCheckoutIntent(existing, client);
    const id = randomUUID();
    const { rows: intents } = await client.query<CheckoutIntent>(
      `insert into checkout_intents (id, user_id, plan, environment, organization_id, product_id, provider, amount, currency, merchant_id, checkout_id)
       values ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, case when $7 = 'bayadgate' then $1::uuid::text else null end) returning ${columns}`,
      [id, userId, plan, binding.environment, binding.organizationId, binding.productId, binding.provider, binding.amount, binding.currency, binding.merchantId],
    );
    await client.query('commit');
    return { intent: intents[0], reserved: true } as const;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function attachBayadGateUrl(intent: CheckoutIntent, url: string): Promise<boolean> {
  const result = await getPool().query(
    `update checkout_intents set checkout_url = $3 where user_id = $1 and id = $2 and provider = 'bayadgate' and checkout_url is null`,
    [intent.userId, intent.id, url],
  );
  return result.rowCount === 1;
}

export async function attachCheckoutId(intent: CheckoutIntent, checkoutId: string): Promise<boolean> {
  const result = await getPool().query(
    `update checkout_intents set checkout_id = $3 where user_id = $1 and id = $2 and checkout_id is null`,
    [intent.userId, intent.id, checkoutId],
  );
  return result.rowCount === 1;
}
export async function releaseCheckoutIntent(intent: CheckoutIntent, db: PoolClient | ReturnType<typeof getPool> = getPool()) {
  await db.query('delete from checkout_intents where user_id = $1 and id = $2', [intent.userId, intent.id]);
}
