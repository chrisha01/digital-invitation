import { createHmac } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as webhook } from '@/app/api/polar/webhook/route';
import { getPool } from '@/lib/db';
import { PLAN_PRICES, type PlanKey } from '@/lib/plan-caps';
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

if (!database.endsWith('_test')) {
  throw new Error(
    `Refusing to run the purchase tests against "${database || 'no database'}". ` +
      'Set DATABASE_URL to a database whose name ends in _test, apply db/migrations, and run again.',
  );
}

// The webhook reads which plan a product sells from the environment.
process.env.POLAR_PRODUCT_LETTER = 'prod_letter_db_test';
process.env.POLAR_PRODUCT_SUITE = 'prod_suite_db_test';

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

const purchase = (userId: string, transactionId: string, plan: PlanKey) => ({
  transactionId,
  userId,
  plan,
  amount: PLAN_PRICES[plan],
  currency: 'usd',
});

beforeEach(async () => {
  const pool = getPool();
  await pool.query("delete from purchases where user_id like 'user_buytest_%'");
  await pool.query("delete from users where id like 'user_buytest_%'");
});

afterAll(async () => {
  await getPool().end();
});

describe('recording a payment', () => {
  it('raises the plan and keeps a receipt', async () => {
    const userId = await makeUser('note');

    expect(await recordPurchase(purchase(userId, 'ord_buy_1', 'letter'))).toBe('upgraded');
    expect(await planOf(userId)).toBe('letter');
    expect(await receipts(userId)).toBe(1);

    // A store write drops the cached per-owner lists; the account page reads the
    // plan from the users row, so the next request already sees it.
    const again = await recordPurchase(purchase(userId, 'ord_buy_1', 'letter'));
    expect(again).toBe('duplicate');
    expect(await receipts(userId)).toBe(1);
    expect(await planOf(userId)).toBe('letter');
  });

  it('never lowers a plan that is already larger', async () => {
    const userId = await makeUser('suite');

    expect(await recordPurchase(purchase(userId, 'ord_buy_2', 'letter'))).toBe('recorded');
    expect(await planOf(userId)).toBe('suite');
    // The payment still has a receipt, even though it changed nothing.
    expect(await receipts(userId)).toBe(1);
  });

  it('keeps no receipt for an account that does not exist', async () => {
    const userId = 'user_buytest_missing';

    expect(await recordPurchase(purchase(userId, 'ord_buy_3', 'letter'))).toBe('unknown-user');
    expect(await receipts(userId)).toBe(0);
  });
});

describe("polar's webhook", () => {
  const secret = `polar_whs_${Buffer.from('db-test-signing-key').toString('base64')}`;
  const key = Buffer.from('db-test-signing-key');

  function body(userId: string, orderId: string, overrides: Record<string, unknown> = {}) {
    return JSON.stringify({
      type: 'order.paid',
      data: {
        id: orderId,
        status: 'paid',
        paid: true,
        amount: PLAN_PRICES.suite,
        currency: 'usd',
        product_id: process.env.POLAR_PRODUCT_SUITE,
        external_customer_id: userId,
        metadata: { user_id: userId, plan: 'suite' },
        customer: { external_id: userId, email: 'buyer@example.invalid' },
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
    const payload = body(userId, 'ord_hook_1');

    const unsigned = await call(payload, { 'content-type': 'application/json' });
    expect(unsigned.status).toBe(400);
    expect(await planOf(userId)).toBe('note');

    const headers = signedHeaders(payload);
    // An edited body no longer matches the signature it arrived with.
    const tampered = await call(payload.replace('"paid":true', '"paid":false'), headers);
    expect(tampered.status).toBe(400);
    expect(await planOf(userId)).toBe('note');

    // Correctly signed but unpaid: acknowledged, and nothing is applied.
    const unpaid = body(userId, 'ord_hook_unpaid', { status: 'pending', paid: false });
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
    const payload = JSON.stringify({
      type: 'order.created',
      data: { id: 'ord_pending_1', status: 'pending', paid: false },
    });

    const response = await call(payload, signedHeaders(payload));
    expect(response.status).toBe(200);
    expect((await response.json()).applied).toBe(false);
    expect(await planOf(userId)).toBe('note');
  });

  it('refuses every delivery when the endpoint has no secret', async () => {
    delete process.env.POLAR_WEBHOOK_SECRET;
    const userId = await makeUser('note');
    const payload = body(userId, 'ord_hook_2');

    const response = await call(payload, signedHeaders(payload));
    expect(response.status).toBe(503);
    expect(await planOf(userId)).toBe('note');
  });
});
