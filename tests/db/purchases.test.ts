import { createHmac } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as webhook } from '@/app/api/polar/webhook/route';
import { confirmCheckoutReturn } from '@/lib/checkout-return';
import { getPool } from '@/lib/db';
import { PLAN_PRICES, type PlanKey } from '@/lib/plan-caps';
import type { PaidCheckout, PaidPlan } from '@/lib/billing';
import { recordPurchase } from '@/lib/purchases';

/**
 * The checkout's money path, against a real Postgres: a payment is recorded
 * once, the plan only ever rises, and the public webhook changes nothing
 * without Polar's signature.
 */

const connection = process.env.DATABASE_URL?.trim() ?? '';
const database = (() => {
  try {
    return new URL(connection).pathname.replace(/^\//, '');
  } catch {
    return '';
  }
})();

if (!database.endsWith('_test') || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(connection).hostname)) {
  throw new Error(
    `Refusing to run the purchase tests against "${database || 'no database'}". ` +
      'Set DATABASE_URL to a database whose name ends in _test, apply db/migrations, and run again.',
  );
}

const products = {
  letter: '00000000-0000-4000-8000-000000000011',
  suite: '00000000-0000-4000-8000-000000000012',
};
const ORGANIZATION_ID = '00000000-0000-4000-8000-000000000010';
const CHECKOUT_ID = '00000000-0000-4000-8000-abcdef000013';
const ORDER_ID = '00000000-0000-4000-8000-000000000014';
const INTENT_ID = '00000000-0000-4000-8000-000000000015';

let counter = 0;

async function makeUser(plan: PlanKey): Promise<string> {
  counter += 1;
  const id = `user_buytest_${Date.now()}_${counter}`;
  const now = new Date().toISOString();
  await getPool().query(
    `insert into users (id, name, email, salt, hash, created_at, password_changed_at, plan)
     values ($1, $2, $3, 'salt', 'hash', $4, $4, $5)`,
    [id, 'Billing Test', `${id}@billing-test.invalid`, now, plan],
  );
  return id;
}

async function planOf(userId: string): Promise<string> {
  const { rows } = await getPool().query<{ plan: string }>('select plan from users where id = $1', [
    userId,
  ]);
  return rows[0]?.plan ?? 'missing';
}

async function receipts(userId: string): Promise<number> {
  const { rows } = await getPool().query<{ total: number }>(
    'select count(*)::int as total from purchases where user_id = $1',
    [userId],
  );
  return rows[0].total;
}

const purchase = (userId: string, transactionId: string, plan: PaidPlan): PaidCheckout => ({
  transactionId,
  userId,
  plan,
  amount: PLAN_PRICES[plan],
  currency: 'usd',
  intentId: INTENT_ID,
  orderId: ORDER_ID,
  environment: 'sandbox',
  organizationId: ORGANIZATION_ID,
  productId: products[plan],
});

async function makeIntent(userId: string, plan: PaidPlan, checkoutId: string | null = CHECKOUT_ID) {
  await getPool().query(
    `insert into checkout_intents (user_id, id, plan, environment, organization_id, product_id, checkout_id)
     values ($1, $2, $3, 'sandbox', $4, $5, $6)`,
    [userId, INTENT_ID, plan, ORGANIZATION_ID, products[plan], checkoutId],
  );
}

beforeEach(async () => {
  for (const [key, value] of Object.entries({ POLAR_ACCESS_TOKEN: 'fixture', POLAR_WEBHOOK_SECRET: '',
    POLAR_SERVER: 'sandbox', POLAR_CHECKOUT_ENABLED: '0', POLAR_ORGANIZATION_ID: ORGANIZATION_ID,
    POLAR_PRODUCT_LETTER: products.letter, POLAR_PRODUCT_SUITE: products.suite, POLAR_API_BASE: '' })) vi.stubEnv(key, value);
  const pool = getPool();
  await pool.query("delete from purchases where user_id like 'user_buytest_%'");
  await pool.query("delete from users where id like 'user_buytest_%'");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await getPool().end();
});

describe('recording a payment', () => {
  it('does not fulfill a verified payment without an account-bound checkout intent', async () => {
    const userId = await makeUser('note');
    expect(await recordPurchase(purchase(userId, CHECKOUT_ID, 'letter'))).toBe('unmatched');
    expect(await planOf(userId)).toBe('note');
    expect(await receipts(userId)).toBe(0);
  });
  it('raises the plan and keeps a receipt', async () => {
    const userId = await makeUser('note');

    await makeIntent(userId, 'letter');
    expect(await recordPurchase(purchase(userId, CHECKOUT_ID, 'letter'))).toBe('upgraded');
    expect((await getPool().query('select 1 from checkout_intents where user_id = $1', [userId])).rowCount).toBe(0);
    expect(await planOf(userId)).toBe('letter');
    expect(await receipts(userId)).toBe(1);

    // A store write drops the cached per-owner lists; the account page reads the
    // plan from the users row, so the next request already sees it.
    const again = await recordPurchase(purchase(userId, CHECKOUT_ID, 'letter'));
    expect(again).toBe('duplicate');
    expect(await receipts(userId)).toBe(1);
    expect(await planOf(userId)).toBe('letter');
  });

  it('never lowers a plan that is already larger', async () => {
    const userId = await makeUser('suite');

    await makeIntent(userId, 'letter');
    expect(await recordPurchase(purchase(userId, CHECKOUT_ID, 'letter'))).toBe('recorded');
    expect(await planOf(userId)).toBe('suite');
    // The payment still has a receipt, even though it changed nothing.
    expect(await receipts(userId)).toBe(1);
  });

  it('keeps no receipt for an account that does not exist', async () => {
    const userId = 'user_buytest_missing';

    expect(await recordPurchase(purchase(userId, CHECKOUT_ID, 'letter'))).toBe('unknown-user');
    expect(await receipts(userId)).toBe(0);
  });
});

describe("polar's webhook", () => {
  const secret = `whsec_${Buffer.from('db-test-signing-key').toString('base64')}`;
  const key = Buffer.from('db-test-signing-key');

  function body(userId: string, overrides: Record<string, unknown> = {}, type = 'order.paid') {
    return JSON.stringify({
      type,
      api_version: '2026-10',
      timestamp: '2026-01-01T00:00:00.000Z',
      data: {
        id: ORDER_ID,
        checkout_id: CHECKOUT_ID,
        status: 'paid',
        paid: true,
        subtotal_amount: PLAN_PRICES.suite,
        discount_amount: 0,
        net_amount: PLAN_PRICES.suite,
        tax_amount: 100,
        total_amount: PLAN_PRICES.suite + 100,
        currency: 'usd',
        product_id: products.suite,
        product: { id: products.suite, organization_id: ORGANIZATION_ID, is_recurring: false },
        subscription_id: null, discount_id: null, refunded_amount: 0, refunded_tax_amount: 0,
        metadata: { user_id: userId, plan: 'suite', intent_id: INTENT_ID },
        customer: { external_id: userId, organization_id: ORGANIZATION_ID, email: 'buyer@example.invalid' },
        ...overrides,
      },
    });
  }

  function signature(payload: string, at = Math.floor(Date.now() / 1000), id = 'msg_1') {
    const hmac = createHmac('sha256', key).update(`${id}.${at}.${payload}`).digest('base64');
    return `v1,${hmac}`;
  }

  function signedHeaders(payload: string, overrides: Record<string, string> = {}) {
    const at = Math.floor(Date.now() / 1000);
    return {
      'content-type': 'application/json',
      'webhook-id': 'msg_1',
      'webhook-timestamp': String(at),
      'webhook-signature': signature(payload, at),
      ...overrides,
    };
  }

  function call(payload: string, headers: Record<string, string>) {
    return webhook(
      new Request('http://localhost/api/polar/webhook', {
        method: 'POST',
        headers,
        body: payload,
      }),
    );
  }

  it('upgrades on a signed, paid order and nothing else', async () => {
    process.env.POLAR_WEBHOOK_SECRET = secret;
    const userId = await makeUser('note');
    const payload = body(userId);
    await makeIntent(userId, 'suite', null);

    const unsigned = await call(payload, { 'content-type': 'application/json' });
    expect(unsigned.status).toBe(400);
    expect(await planOf(userId)).toBe('note');

    const headers = signedHeaders(payload);
    // An edited body no longer matches the signature it arrived with.
    const tampered = await call(payload.replace('"paid":true', '"paid":false'), headers);
    expect(tampered.status).toBe(400);
    expect(await planOf(userId)).toBe('note');

    // Correctly signed but unpaid: acknowledged, and nothing is applied.
    const unpaid = body(userId, { status: 'pending', paid: false });
    const unpaidResponse = await call(unpaid, signedHeaders(unpaid));
    expect(unpaidResponse.status).toBe(200);
    expect((await unpaidResponse.json()).applied).toBe(false);
    expect(await planOf(userId)).toBe('note');

    const accepted = await call(payload, headers);
    expect(accepted.status).toBe(200);
    expect((await accepted.json()).outcome).toBe('upgraded');
    expect(await planOf(userId)).toBe('suite');
  });

  it('acknowledges a delivery for another event without touching a plan', async () => {
    process.env.POLAR_WEBHOOK_SECRET = secret;
    const userId = await makeUser('note');
    // An order.created can contain a paid order, but only order.paid is actionable.
    const payload = body(userId, {}, 'order.created');

    const response = await call(payload, signedHeaders(payload));
    expect(response.status).toBe(200);
    expect((await response.json()).applied).toBe(false);
    expect(await planOf(userId)).toBe('note');
  });

  it.each(['return first', 'webhook first', 'concurrent'])(
    'records one checkout across %s delivery, then replay', async (mode) => {
      vi.stubEnv('POLAR_WEBHOOK_SECRET', secret);
      vi.stubEnv('POLAR_ACCESS_TOKEN', 'polar_oat_test');
      const userId = await makeUser('note');
      const payload = body(userId);
      await makeIntent(userId, 'suite');
      vi.stubGlobal('fetch', async (url: string) => {
        expect(new URL(url).pathname).toBe('/v1/orders/');
        expect(new URL(url).searchParams.get('checkout_id')).toBe(CHECKOUT_ID);
        return Response.json({ items: [JSON.parse(payload).data], pagination: { total_count: 1 } });
      });
      const fromReturn = () => confirmCheckoutReturn(CHECKOUT_ID.toUpperCase(), userId);
      const fromWebhook = async () => {
        const response = await call(payload, signedHeaders(payload));
        expect(response.status).toBe(200);
        return (await response.json()).outcome;
      };
      const outcomes = mode === 'concurrent'
        ? await Promise.all([fromReturn(), fromWebhook()])
        : mode === 'return first'
          ? [await fromReturn(), await fromWebhook()]
          : [await fromWebhook(), await fromReturn()];
      expect(outcomes.sort()).toEqual(['duplicate', 'upgraded']);
      expect(await fromWebhook()).toBe('duplicate');
      expect(await fromReturn()).toBe('duplicate');
      expect(await confirmCheckoutReturn(CHECKOUT_ID, 'another-user')).toBeNull();
      const { rows } = await getPool().query('select external_id from purchases where user_id = $1', [userId]);
      expect(rows).toEqual([{ external_id: CHECKOUT_ID }]);
      expect(await planOf(userId)).toBe('suite');
    },
  );

  it('refuses every delivery when the endpoint has no secret', async () => {
    delete process.env.POLAR_WEBHOOK_SECRET;
    const userId = await makeUser('note');
    const payload = body(userId);

    const response = await call(payload, signedHeaders(payload));
    expect(response.status).toBe(503);
    expect(await planOf(userId)).toBe('note');
  });
});
