import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiBase,
  checkoutConfigured,
  fetchOrderForCheckout,
  polarConfig,
  verifyCatalog,
  type PolarConfig,
  planForProductId,
  productIdForPlan,
  readOrderPaid,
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

const CHECKOUT_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_CHECKOUT_ID = '00000000-0000-4000-8000-000000000002';
const PRODUCTS = {
  letter: '00000000-0000-4000-8000-000000000011',
  suite: '00000000-0000-4000-8000-000000000012',
};

const ORGANIZATION = '00000000-0000-4000-8000-000000000020';
const INTENT = '00000000-0000-4000-8000-000000000021';
const CONFIG: PolarConfig = { environment: 'sandbox', organizationId: ORGANIZATION, products: PRODUCTS };

beforeEach(() => {
  for (const [key, value] of Object.entries({ POLAR_ACCESS_TOKEN: 'fixture', POLAR_WEBHOOK_SECRET: SW_SECRET,
    POLAR_PRODUCT_LETTER: PRODUCTS.letter, POLAR_PRODUCT_SUITE: PRODUCTS.suite, POLAR_ORGANIZATION_ID: ORGANIZATION,
    POLAR_SERVER: 'sandbox', POLAR_CHECKOUT_ENABLED: '1', POLAR_API_BASE: '' })) vi.stubEnv(key, value);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const NOW = 1_760_000_000_000; // a fixed clock so the tolerance is deterministic

/** An endpoint whose secret is its own bytes (the pre-Standard-Webhooks scheme). */
const RAW_SECRET = `whsec_${Buffer.from('legacy-test-secret').toString('base64')}`;

/** The scheme Polar signs with now: a base64 key behind a prefix. */
const SW_SECRET = `whsec_${Buffer.from('a-standard-webhooks-key').toString('base64')}`;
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
    id: OTHER_CHECKOUT_ID,
    checkout_id: CHECKOUT_ID,
    status: 'paid',
    paid: true,
    subtotal_amount: PLAN_PRICES.letter,
    discount_amount: 0,
    net_amount: PLAN_PRICES.letter,
    tax_amount: 170,
    total_amount: PLAN_PRICES.letter + 170,
    currency: 'usd',
    product_id: PRODUCTS.letter,
    subscription_id: null, discount_id: null, refunded_amount: 0, refunded_tax_amount: 0,
    product: { id: PRODUCTS.letter, is_recurring: false, organization_id: ORGANIZATION },
    metadata: { user_id: 'user_1', plan: 'letter', intent_id: INTENT },
    customer: { external_id: 'user_1', organization_id: ORGANIZATION },
    ...overrides,
  };
}

function paidOrder(overrides: Record<string, unknown> = {}) {
  return { type: 'order.paid', api_version: '2026-10', timestamp: '2026-01-01T00:00:00.000Z', data: orderObject(overrides) };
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

  it('requires explicit configuration before enabling checkout', () => {
    expect(checkoutConfigured()).toBe(true);
    expect(polarConfig()).toEqual(CONFIG);
    vi.stubEnv('POLAR_CHECKOUT_ENABLED', '0');
    expect(checkoutConfigured()).toBe(false);
    expect(polarConfig()).toEqual(CONFIG); // existing orders can still be delivered
  });

  it.each([['POLAR_WEBHOOK_SECRET', ''], ['POLAR_ACCESS_TOKEN', ''],
    ['POLAR_SERVER', ''], ['POLAR_ORGANIZATION_ID', 'not-a-uuid'],
    ['POLAR_PRODUCT_LETTER', PRODUCTS.suite], ['POLAR_API_BASE', 'https://other.invalid'],
  ])('fails closed on invalid configuration: %s', (key, value) => {
    vi.stubEnv(key, value);
    expect(polarConfig()).toBeNull();
    expect(checkoutConfigured()).toBe(false);
  });
});

describe("polar's signature", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  const payload = JSON.stringify({ hello: 'world' });

  it('accepts a delivery signed with the standard webhooks key', () => {
    expect(verifyPolarSignature(payload, headers(sign(payload)), SW_SECRET)).toBe(true);
  });

  it('also accepts an endpoint whose secret is its own bytes', () => {
    const legacy = sign(payload, Buffer.from(RAW_SECRET));
    expect(verifyPolarSignature(payload, headers(legacy), RAW_SECRET)).toBe(true);
  });

  it('accepts a header that carries more than one signature', () => {
    const other = sign(payload, Buffer.from('another-key'));
    expect(
      verifyPolarSignature(payload, headers(`${other} ${sign(payload)}`), SW_SECRET),
    ).toBe(true);
  });

  it('rejects another secret, a tampered body and a missing header', () => {
    expect(
      verifyPolarSignature(payload, headers(sign(payload, Buffer.from('wrong'))), SW_SECRET),
    ).toBe(false);
    expect(verifyPolarSignature(`${payload} `, headers(sign(payload)), SW_SECRET)).toBe(
      false,
    );
    expect(verifyPolarSignature(payload, headers(null), SW_SECRET)).toBe(false);
    expect(verifyPolarSignature(payload, { id: 'msg_1', timestamp: '1', signature: null }, SW_SECRET)).toBe(
      false,
    );
    // Nothing signed over another delivery's id is this delivery.
    expect(
      verifyPolarSignature(payload, headers(sign(payload, SW_KEY, 'msg_2')), SW_SECRET),
    ).toBe(false);
  });

  it('rejects a signature that is not v1, or has no version at all', () => {
    const bare = sign(payload).replace('v1,', '');
    expect(verifyPolarSignature(payload, headers(bare), SW_SECRET)).toBe(false);
    expect(
      verifyPolarSignature(payload, headers(sign(payload).replace('v1,', 'v2,')), SW_SECRET),
    ).toBe(false);
  });

  it('rejects a captured delivery replayed after the tolerance', () => {
    const old = Math.floor(NOW / 1000) - 600;
    const stale = sign(payload, SW_KEY, 'msg_1', old);
    expect(verifyPolarSignature(payload, headers(stale, 'msg_1', old), SW_SECRET)).toBe(
      false,
    );
    // The same delivery inside the window is still fine.
    vi.setSystemTime(NOW - 400_000);
    expect(verifyPolarSignature(payload, headers(stale, 'msg_1', old), SW_SECRET)).toBe(true);
    // A timestamp that is not a number cannot be aged at all.
    expect(
      verifyPolarSignature(payload, { id: 'msg_1', timestamp: 'soon', signature: sign(payload) }, SW_SECRET),
    ).toBe(false);
  });
});

const canonical = {
  transactionId: CHECKOUT_ID, userId: 'user_1', plan: 'letter', amount: PLAN_PRICES.letter,
  currency: 'usd', intentId: INTENT, orderId: OTHER_CHECKOUT_ID,
  organizationId: ORGANIZATION, productId: PRODUCTS.letter, environment: 'sandbox',
};

describe('a paid order', () => {
  it('reads the canonical checkout and exact pre-tax amount from a paid order', () => {
    expect(readOrderPaid(paidOrder(), CONFIG)).toEqual(canonical);
  });

  it.each([
    { checkout_id: null }, { checkout_id: 'chk_legacy' }, { id: 'invalid' },
    { subtotal_amount: 100 }, { paid: false }, { currency: undefined },
    { status: 'pending' }, { status: 'refunded' }, { product_id: 'unknown' },
    { net_amount: 100 }, { currency: 'gbp' }, { metadata: null },
    { metadata: { user_id: 'user_1', plan: 'letter' } },
    { customer: { external_id: 'user_2', organization_id: ORGANIZATION } },
    { customer: { external_id: 'user_1', organization_id: OTHER_CHECKOUT_ID } },
    { product: { id: PRODUCTS.letter, is_recurring: true, organization_id: ORGANIZATION } },
    { product: { id: PRODUCTS.letter, is_recurring: false, organization_id: OTHER_CHECKOUT_ID } },
    { discount_amount: 1 }, { discount_id: OTHER_CHECKOUT_ID }, { total_amount: 1 },
    { tax_amount: -1 }, { refunded_amount: 1 }, { refunded_tax_amount: 1 },
    { subscription_id: OTHER_CHECKOUT_ID },
  ])('rejects a malformed or unrelated payment: %j', (override) => {
    expect(readOrderPaid(paidOrder(override), CONFIG)).toBeNull();
  });

  it('requires a versioned order.paid envelope', () => {
    expect(readOrderPaid(orderObject(), CONFIG)).toBeNull();
    expect(readOrderPaid({ ...paidOrder(), type: 'order.created' }, CONFIG)).toBeNull();
    expect(readOrderPaid({ ...paidOrder(), api_version: '2026-04' }, CONFIG)).toBeNull();
  });
});

describe('looking up a paid order for a return', () => {
  it.each(['sandbox', 'production'] as const)('fetches the uniquely matching order in %s', async (environment) => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    fetch.mockResolvedValue(Response.json({ items: [orderObject()], pagination: { total_count: 1 } }));
    vi.stubGlobal('fetch', fetch);
    expect(await fetchOrderForCheckout({ ...CONFIG, environment }, CHECKOUT_ID)).toEqual({ ...canonical, environment });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    const parsed = new URL(String(url));
    const host = environment === 'sandbox' ? 'sandbox-api.polar.sh' : 'api.polar.sh';
    expect(apiBase({ ...CONFIG, environment })).toBe(`https://${host}/v1`);
    expect(parsed.origin + parsed.pathname).toBe(`https://${host}/v1/orders/`);
    expect(Object.fromEntries(parsed.searchParams)).toEqual({ checkout_id: CHECKOUT_ID, organization_id: ORGANIZATION, limit: '2' });
    expect(init).toMatchObject({ method: 'GET', redirect: 'error', cache: 'no-store',
      headers: { authorization: 'Bearer fixture', 'Polar-Version': '2026-10' } });
  });

  it.each([
    { items: [], pagination: { total_count: 0 } },
    { items: [orderObject(), orderObject()], pagination: { total_count: 2 } },
    { items: [orderObject()], pagination: { total_count: 2 } },
    { items: [orderObject({ checkout_id: OTHER_CHECKOUT_ID })], pagination: { total_count: 1 } },
    { items: [orderObject({ status: 'pending' })], pagination: { total_count: 1 } },
    { id: CHECKOUT_ID, status: 'succeeded' },
  ])('does not turn an ambiguous, wrong or unpaid result into a purchase', async (result) => {
    vi.stubGlobal('fetch', async () => Response.json(result));
    expect(await fetchOrderForCheckout(CONFIG, CHECKOUT_ID)).toBeNull();
  });
});

describe('catalog verification', () => {
  const PRICE = { id: OTHER_CHECKOUT_ID, product_id: PRODUCTS.letter, is_archived: false, source: 'catalog',
    amount_type: 'fixed', tax_behavior: 'exclusive', price_currency: 'usd', price_amount: PLAN_PRICES.letter };
  const product = { id: PRODUCTS.letter, organization_id: ORGANIZATION, is_archived: false,
    is_recurring: false, recurring_interval: null, recurring_interval_count: null, prices: [PRICE] };
  const suite = { ...product, id: PRODUCTS.suite, prices: [{ ...PRICE, id: INTENT, product_id: PRODUCTS.suite,
    price_amount: PLAN_PRICES.suite }] };
  const catalog = (letter: unknown) => {
    vi.stubGlobal('fetch', async (url: string) => Response.json(url.endsWith(PRODUCTS.letter) ? letter : suite));
    return verifyCatalog(CONFIG);
  };
  it('accepts exactly one active catalog price per paid plan', async () => {
    expect(await catalog(product)).toEqual({ letter: OTHER_CHECKOUT_ID, suite: INTENT });
  });
  it.each([
    { is_recurring: true }, { recurring_interval: 'month' }, { is_archived: true },
    { organization_id: OTHER_CHECKOUT_ID }, { prices: [{ ...PRICE, price_amount: PLAN_PRICES.letter - 1 }] },
    { prices: [{ ...PRICE, price_currency: 'eur' }] }, { prices: [{ ...PRICE, amount_type: 'custom' }] },
    { prices: [{ ...PRICE, tax_behavior: 'inclusive' }] }, { prices: [{ ...PRICE, source: 'ad_hoc' }] },
    { prices: [PRICE, { ...PRICE, id: CHECKOUT_ID }] },
  ])('rejects a mismatched or ambiguous catalog: %j', async (override) => {
    expect(await catalog({ ...product, ...override })).toBeNull();
  });
});
