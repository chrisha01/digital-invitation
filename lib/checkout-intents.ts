import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { type CheckoutBinding, type PaidCheckout, type PaidPlan, type PolarConfig } from './billing';
import { getPool } from './db';
import { paidPlansAbove } from './plan-caps';

export type CheckoutIntent = CheckoutBinding & {
  environment: PolarConfig['environment'];
  organizationId: string;
  productId: string;
};
const columns = `id, user_id as "userId", plan, checkout_id as "checkoutId",
  environment, organization_id as "organizationId", product_id as "productId"`;

export async function findCheckoutIntent(userId: string, db: PoolClient | ReturnType<typeof getPool> = getPool()) {
  const { rows } = await db.query<CheckoutIntent>(`select ${columns} from checkout_intents where user_id = $1`, [userId]);
  return rows[0] ?? null;
}
export function samePolarConfig(intent: CheckoutIntent, config: PolarConfig): boolean {
  return intent.environment === config.environment && intent.organizationId === config.organizationId &&
    intent.productId === config.products[intent.plan];
}
export function matchesPayment(intent: CheckoutIntent | null, paid: PaidCheckout): boolean {
  return Boolean(intent && intent.id === paid.intentId && (!intent.checkoutId || intent.checkoutId === paid.transactionId) &&
    intent.userId === paid.userId && intent.plan === paid.plan && intent.environment === paid.environment &&
    intent.organizationId === paid.organizationId && intent.productId === paid.productId);
}

/** Lock the authoritative user's plan, then commit the reservation before any POST. */
export async function reserveCheckoutIntent(userId: string, plan: PaidPlan, config: PolarConfig,
  terminalIntentId: string | null) {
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
      `insert into checkout_intents (id, user_id, plan, environment, organization_id, product_id)
       values ($1, $2, $3, $4, $5, $6) returning ${columns}`,
      [id, userId, plan, config.environment, config.organizationId, config.products[plan]],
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
