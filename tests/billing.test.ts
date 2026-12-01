import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiBase,
  checkoutConfigured,
  fetchPaidCheckout,
  planForProductId,
  productIdForPlan,
  readOrderPaid,
  readPaidCheckout,
  verifyPolarSignature,
} from '@/lib/billing';
import { PLAN_PRICES, money, paidPlansAbove, planRank } from '@/lib/plan-caps';
import { PLANS } from '@/lib/plans';

/**
 * The checkout's pure half: which plan a request may buy, what it costs, which
 * Polar product sells it, and whether a delivery really came from Polar.
 * Nothing here talks to Polar or Postgres, so the rules are testable without
 * either.
 */

const PRODUCTS = { letter: 'prod_letter_test', suite: 'prod_suite_test' };

beforeEach(() => {
  process.env.POLAR_PRODUCT_LETTER = PRODUCTS.letter;
  process.env.POLAR_PRODUCT_SUITE = PRODUCTS.suite;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.POLAR_ACCESS_TOKEN;
  delete process.env.POLAR_WEBHOOK_SECRET;
  delete process.env.POLAR_SERVER;
  delete process.env.POLAR_API_BASE;
  delete process.env.POLAR_PRODUCT_LETTER;
  delete process.env.POLAR_PRODUCT_SUITE;
});

const NOW = 1_760_000_000_000; // a fixed clock so the tolerance is deterministic

/** An endpoint whose secret is its own bytes (the pre-Standard-Webhooks scheme). */
const RAW_SECRET = 'my-plain-secret-0123456789';

/** The scheme Polar signs with now: a base64 key behind a prefix. */
const SW_SECRET = `polar_whs_${Buffer.from('a-standard-webhooks-key').toString('base64')}`;
const SW_KEY = Buffer.from('a-standard-webhooks-key');

/** A `webhook-signature` value: `v1,<base64 HMAC of id.timestamp.body>`. */
function sign(
  body: string,
  key: Buffer = SW_KEY,
  id = 'msg_1',
  timestamp = Math.floor(NOW / 1000),
): string {
  const hmac = createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
  return `v1,${hmac}`;
}

function headers(signature: string | null, id = 'msg_1', timestamp = Math.floor(NOW / 1000)) {
  return { id, timestamp: String(timestamp), signature };
}

function orderObject(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ord_test_123',
    status: 'paid',
    paid: true,
    amount: PLAN_PRICES.letter,
    currency: 'usd',
    product_id: PRODUCTS.letter,
    external_customer_id: 'user_1',
    metadata: { user_id: 'user_1', plan: 'letter' },
    customer: { external_id: 'user_1', email: 'buyer@example.invalid' },
    ...overrides,
  };
}

function paidOrder(overrides: Record<string, unknown> = {}) {
  return { type: 'order.paid', data: orderObject(overrides) };
}

function checkoutObject(overrides: Record<string, unknown> = {}) {
  return {
    id: 'chk_test_123',
    status: 'succeeded',
    amount: PLAN_PRICES.suite,
    currency: 'usd',
    product_id: PRODUCTS.suite,
    external_customer_id: 'user_1',
    metadata: { user_id: 'user_1', plan: 'suite' },
    ...overrides,
  };
}

describe('what a plan costs', () => {
  it('prints the same amount the price table charges', () => {
    expect(PLANS.map((plan) => plan.amount)).toEqual([
      money(PLAN_PRICES.note),
      money(PLAN_PRICES.letter),
      money(PLAN_PRICES.suite),
    ]);
    expect(money(PLAN_PRICES.letter)).toBe('$23.65');
  });

  it('writes cents as dollars, including the cents that are not zero', () => {
    expect(money(0)).toBe('$0');
    expect(money(2400)).toBe('$24');
    expect(money(2450)).toBe('$24.50');
  });

  it('ranks the plans and offers only the ones above the current one', () => {
    expect(planRank('note')).toBeLessThan(planRank('letter'));
    expect(planRank('letter')).toBeLessThan(planRank('suite'));

    expect(paidPlansAbove('note')).toEqual(['letter', 'suite']);
    expect(paidPlansAbove('letter')).toEqual(['suite']);
    expect(paidPlansAbove('suite')).toEqual([]);
    // An unknown plan fails closed to the smallest one, so it can buy the rest.
    expect(paidPlansAbove('legend')).toEqual(['letter', 'suite']);
  });
});

describe('the products that sell a plan', () => {
  it('maps a paid plan to its configured product, and back', () => {
    expect(productIdForPlan('letter')).toBe(PRODUCTS.letter);
    expect(productIdForPlan('suite')).toBe(PRODUCTS.suite);
    expect(planForProductId(PRODUCTS.letter)).toBe('letter');
    expect(planForProductId(PRODUCTS.suite)).toBe('suite');
  });

  it('never sells the free plan, or a product this build does not know', () => {
    expect(productIdForPlan('note')).toBeNull();
    expect(planForProductId('prod_somebody_else')).toBeNull();
    expect(planForProductId(null)).toBeNull();
  });

  it('is configured only with a token, a secret and both products', () => {
    process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test';
    process.env.POLAR_WEBHOOK_SECRET = SW_SECRET;
    expect(checkoutConfigured()).toBe(true);

    delete process.env.POLAR_WEBHOOK_SECRET;
    expect(checkoutConfigured()).toBe(false);
  });
});

describe("polar's signature", () => {
  const payload = JSON.stringify({ hello: 'world' });

  it('accepts a delivery signed with the standard webhooks key', () => {
    expect(verifyPolarSignature(payload, headers(sign(payload)), SW_SECRET, 300, NOW)).toBe(true);
  });

  it('also accepts an endpoint whose secret is its own bytes', () => {
    const legacy = sign(payload, Buffer.from(RAW_SECRET));
    expect(verifyPolarSignature(payload, headers(legacy), RAW_SECRET, 300, NOW)).toBe(true);
  });

  it('accepts a header that carries more than one signature', () => {
    const other = sign(payload, Buffer.from('another-key'));
    expect(
      verifyPolarSignature(payload, headers(`${other} ${sign(payload)}`), SW_SECRET, 300, NOW),
    ).toBe(true);
  });

  it('rejects another secret, a tampered body and a missing header', () => {
    expect(
      verifyPolarSignature(payload, headers(sign(payload, Buffer.from('wrong'))), SW_SECRET, 300, NOW),
    ).toBe(false);
    expect(verifyPolarSignature(`${payload} `, headers(sign(payload)), SW_SECRET, 300, NOW)).toBe(
      false,
    );
    expect(verifyPolarSignature(payload, headers(null), SW_SECRET, 300, NOW)).toBe(false);
    expect(verifyPolarSignature(payload, { id: 'msg_1', timestamp: '1', signature: null }, SW_SECRET)).toBe(
      false,
    );
    // Nothing signed over another delivery's id is this delivery.
    expect(
      verifyPolarSignature(payload, headers(sign(payload, SW_KEY, 'msg_2')), SW_SECRET, 300, NOW),
    ).toBe(false);
  });

  it('rejects a signature that is not v1, or has no version at all', () => {
    const bare = sign(payload).replace('v1,', '');
    expect(verifyPolarSignature(payload, headers(bare), SW_SECRET, 300, NOW)).toBe(false);
    expect(
      verifyPolarSignature(payload, headers(sign(payload).replace('v1,', 'v2,')), SW_SECRET, 300, NOW),
    ).toBe(false);
  });

  it('rejects a captured delivery replayed after the tolerance', () => {
    const old = Math.floor(NOW / 1000) - 600;
    const stale = sign(payload, SW_KEY, 'msg_1', old);
    expect(verifyPolarSignature(payload, headers(stale, 'msg_1', old), SW_SECRET, 300, NOW)).toBe(
      false,
    );
    // The same delivery inside the window is still fine.
    expect(verifyPolarSignature(payload, headers(stale, 'msg_1', old), SW_SECRET, 900, NOW)).toBe(
      true,
    );
    // A timestamp that is not a number cannot be aged at all.
    expect(
      verifyPolarSignature(payload, { id: 'msg_1', timestamp: 'soon', signature: sign(payload) }, SW_SECRET),
    ).toBe(false);
  });
});

describe('a paid order', () => {
  it('reads the account, plan and amount from a paid order', () => {
    expect(readOrderPaid(paidOrder())).toEqual({
      transactionId: 'ord_test_123',
      userId: 'user_1',
      plan: 'letter',
      amount: PLAN_PRICES.letter,
      currency: 'usd',
    });
  });

  it('credits the account from the customer id when the metadata is gone', () => {
    const paid = readOrderPaid(
      paidOrder({ metadata: null, external_customer_id: null, customer: { external_id: 'user_9' } }),
    );
    expect(paid?.userId).toBe('user_9');
  });

  it('ignores every event it must not act on', () => {
    // Another event type.
    expect(readOrderPaid({ ...paidOrder(), type: 'order.created' })).toBeNull();
    // Not paid yet, by either field.
    expect(readOrderPaid(paidOrder({ status: 'pending', paid: false }))).toBeNull();
    expect(readOrderPaid(paidOrder({ status: 'refunded' }))).toBeNull();
    // A product this build does not sell.
    expect(readOrderPaid(paidOrder({ product_id: 'prod_somebody_else' }))).toBeNull();
    // An amount the price table does not charge.
    expect(readOrderPaid(paidOrder({ amount: 100 }))).toBeNull();
    // Polar charged in a currency this build does not sell in.
    expect(readOrderPaid(paidOrder({ currency: 'gbp' }))).toBeNull();
    // Nothing says which account to credit.
    expect(
      readOrderPaid(paidOrder({ metadata: null, external_customer_id: null, customer: null })),
    ).toBeNull();
    // The metadata and the customer disagree.
    expect(
      readOrderPaid(
        paidOrder({ external_customer_id: 'user_2', customer: { external_id: 'user_2' } }),
      ),
    ).toBeNull();
  });
});

describe('the checkout a buyer comes back with', () => {
  it('reads a succeeded session', () => {
    expect(readPaidCheckout(checkoutObject())).toEqual({
      transactionId: 'chk_test_123',
      userId: 'user_1',
      plan: 'suite',
      amount: PLAN_PRICES.suite,
      currency: 'usd',
    });
  });

  it('ignores a session that is still open, unpaid or another amount', () => {
    expect(readPaidCheckout(checkoutObject({ status: 'open' }))).toBeNull();
    expect(readPaidCheckout(checkoutObject({ status: 'failed' }))).toBeNull();
    expect(readPaidCheckout(checkoutObject({ amount: PLAN_PRICES.letter }))).toBeNull();
  });
});

describe('the session a buyer comes back with', () => {
  /** Stands in for Polar, and records what was asked of it. */
  function stubPolar(answer: () => Response) {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return answer();
    });
    return calls;
  }

  it('asks polar for the checkout and reads it', async () => {
    process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test';
    const calls = stubPolar(() => new Response(JSON.stringify(checkoutObject()), { status: 200 }));

    expect(await fetchPaidCheckout('chk_test_123')).toEqual({
      transactionId: 'chk_test_123',
      userId: 'user_1',
      plan: 'suite',
      amount: PLAN_PRICES.suite,
      currency: 'usd',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(`${apiBase()}/checkouts/chk_test_123`);
    expect(calls[0].url).toBe('https://api.polar.sh/v1/checkouts/chk_test_123');
    const sent = calls[0].init?.headers as Record<string, string>;
    expect(sent.authorization).toBe('Bearer polar_oat_test');
    expect(sent['Polar-Version']).toBe('2026-10');
  });

  it('talks to the sandbox when this build is pointed there', async () => {
    process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test';
    process.env.POLAR_SERVER = 'sandbox';
    const calls = stubPolar(() => new Response(JSON.stringify(checkoutObject()), { status: 200 }));

    await fetchPaidCheckout('chk_test_123');
    expect(calls[0].url).toBe('https://sandbox-api.polar.sh/v1/checkouts/chk_test_123');
  });

  it('does not ask polar about an id that is not a checkout, or without a key', async () => {
    process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test';
    const calls = stubPolar(() => new Response('{}', { status: 200 }));

    expect(await fetchPaidCheckout('not a checkout')).toBeNull();
    expect(await fetchPaidCheckout(undefined)).toBeNull();
    expect(calls).toHaveLength(0);

    delete process.env.POLAR_ACCESS_TOKEN;
    expect(await fetchPaidCheckout('chk_test_123')).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('ignores an open session, another amount and a failure from polar', async () => {
    process.env.POLAR_ACCESS_TOKEN = 'polar_oat_test';
    vi.spyOn(console, 'error').mockImplementation(() => {});

    stubPolar(
      () => new Response(JSON.stringify(checkoutObject({ status: 'open' })), { status: 200 }),
    );
    expect(await fetchPaidCheckout('chk_test_123')).toBeNull();

    stubPolar(
      () => new Response(JSON.stringify(checkoutObject({ amount: 1 })), { status: 200 }),
    );
    expect(await fetchPaidCheckout('chk_test_123')).toBeNull();

    stubPolar(() => new Response('{"detail":"nope"}', { status: 401 }));
    expect(await fetchPaidCheckout('chk_test_123')).toBeNull();
  });
});
