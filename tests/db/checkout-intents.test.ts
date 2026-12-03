import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/checkout/route';
import { readSession } from '@/lib/auth';
import { confirmCheckoutReturn } from '@/lib/checkout-return';
import { getPool } from '@/lib/db';
import { findCheckoutIntent } from '@/lib/checkout-intents';
import { recordPurchase } from '@/lib/purchases';

vi.mock('@/lib/auth', () => ({ readSession: vi.fn(), SESSION_COOKIE: 'envelope_session', forgetUser: vi.fn() }));
vi.mock('@/lib/rate-limit', () => ({ rateGate: vi.fn(async () => ({ ok: true })) }));
const db = new URL(process.env.DATABASE_URL ?? 'postgres://invalid/');
if (db.hostname !== '127.0.0.1' || !db.pathname.endsWith('_test')) throw new Error('Disposable loopback DB required');
const account = 'user_intent_test';
const uuid = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
const [org, letter, suite, checkout, checkout2] = [10, 11, 12, 13, 14].map(uuid);
const url = 'https://sandbox.polar.sh/checkout/session_fixture';
const request = (plan: string) => POST(new NextRequest('https://gatherly.example.invalid/api/checkout', {
  method: 'POST', body: JSON.stringify({ plan }),
}));
function product(id: string) {
  return { id, organization_id: org, is_archived: false, is_recurring: false,
    recurring_interval: null, recurring_interval_count: null, prices: [{
      id: uuid(id === letter ? 15 : 16), product_id: id, source: 'catalog', amount_type: 'fixed', is_archived: false,
      price_currency: 'usd', price_amount: id === letter ? 2365 : 7869, tax_behavior: 'exclusive',
    }] };
}
function polar({ catalog = {}, created = {}, fail = false }: {
  catalog?: Record<string, unknown>; created?: Record<string, unknown>; fail?: boolean;
} = {}) {
  let posts = 0;
  let session: Record<string, unknown> = {};
  const fetch = vi.fn(async (input: string, init?: RequestInit) => {
    expect(init?.headers).toMatchObject({ 'Polar-Version': '2026-10' });
    expect(input).toMatch(/^https:\/\/sandbox-api\.polar\.sh\/v1\//);
    if (input.endsWith(`/products/${letter}`)) return Response.json(product(letter));
    if (input.endsWith(`/products/${suite}`)) return Response.json({ ...product(suite), ...catalog });
    if (init?.method === 'POST') {
      posts++;
      if (fail) throw new Error('connection lost after submission');
      const body = JSON.parse(String(init.body));
      expect(body).toMatchObject({ allow_discount_codes: false, allow_trial: false, currency: 'usd', external_customer_id: account });
      const selected = product(body.products[0]);
      const amount = selected.prices[0].price_amount;
      const id = posts === 1 ? checkout : checkout2;
      session = { id, url, status: 'open', organization_id: org, client_secret: 'session_fixture',
        product_id: selected.id, product: selected, products: [selected], product_price: selected.prices[0],
        prices: { [selected.id]: selected.prices }, currency: 'usd', amount, net_amount: amount,
        discount_amount: 0, discount_id: null, allow_discount_codes: false, allow_trial: false,
        active_trial_interval: null, is_free_product_price: false, is_payment_required: true,
        tax_behavior: null, tax_amount: null, total_amount: amount, expires_at: '2099-01-01T00:00:00Z',
        metadata: body.metadata, external_customer_id: account, success_url: body.success_url.replace('{CHECKOUT_ID}', id), ...created };
      return Response.json(session, { status: 201 });
    }
    if (input.includes('/checkouts/')) return Response.json(session);
    throw new Error(`unexpected request: ${input}`);
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, posts: () => posts, status: (status: string) => { session.status = status; } };
}
beforeEach(async () => {
  for (const [key, value] of Object.entries({ POLAR_ACCESS_TOKEN: 'test', POLAR_WEBHOOK_SECRET: 'test',
    POLAR_SERVER: 'sandbox', POLAR_CHECKOUT_ENABLED: '1', POLAR_ORGANIZATION_ID: org,
    POLAR_PRODUCT_LETTER: letter, POLAR_PRODUCT_SUITE: suite, APP_URL: 'https://gatherly.example.invalid' })) vi.stubEnv(key, value);
  await getPool().query('delete from users where id = $1', [account]);
  await getPool().query(`insert into users (id,name,email,salt,hash,created_at,password_changed_at,plan)
    values ($1,'Buyer','intent@example.invalid','s','h',now(),now(),'note')`, [account]);
  vi.mocked(readSession).mockResolvedValue({ id: account, name: 'Buyer', email: 'intent@example.invalid',
    plan: 'note', createdAt: '', emailVerified: true, sessionVersion: '1' });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
afterAll(async () => { await getPool().end(); });
it('serializes concurrent cross-plan requests and reuses the winner', async () => {
  const provider = polar();
  const responses = await Promise.all([request('letter'), request('suite')]);
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
  expect(provider.posts()).toBe(1);
  expect(await (await request(responses[0].ok ? 'letter' : 'suite')).json()).toEqual({ url });
  expect(provider.posts()).toBe(1);
});
it('blocks both plans while Polar is processing a payment', async () => {
  const provider = polar();
  expect((await request('letter')).status).toBe(200);
  provider.status('confirmed');
  expect((await request('letter')).status).toBe(409);
  expect((await request('suite')).status).toBe(409);
  expect(provider.posts()).toBe(1);
});
it('does not retry a possibly successful remote POST', async () => {
  const provider = polar({ fail: true });
  expect((await request('letter')).status).toBe(502);
  expect((await request('suite')).status).toBe(409);
  expect((await request('letter')).status).toBe(409);
  expect(provider.posts()).toBe(1);
});
it('replaces an explicitly expired checkout only once under concurrency', async () => {
  const provider = polar();
  expect((await request('letter')).status).toBe(200);
  provider.status('expired');
  const responses = await Promise.all([request('suite'), request('letter')]);
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
  expect(provider.posts()).toBe(2);
});
it('validates both products before making any POST', async () => {
  const provider = polar({ catalog: { is_recurring: true } });
  expect((await request('letter')).status).toBe(503);
  expect(provider.posts()).toBe(0);
});
it.each([{ url: 'https://fake.polar.sh/checkout/x' }, { organization_id: suite }, { amount: 1 },
  { tax_behavior: 'inclusive' }, { product_price: { amount_type: 'custom' } }, { status: 'succeeded' },
  { external_customer_id: 'another-account' }, { id: 'not-a-checkout-id' }])('withholds an invalid provider response: %j', async (created) => {
  const provider = polar({ created });
  const response = await request('letter');
  expect(response.status).toBe(502);
  expect(await response.json()).not.toHaveProperty('url');
  expect((await request('suite')).status).toBe(409);
  expect(provider.posts()).toBe(1);
});
it('recognizes only the same account’s local receipt without contacting Polar', async () => {
  const provider = polar();
  expect((await request('letter')).status).toBe(200);
  const intent = await findCheckoutIntent(account);
  expect(await recordPurchase({ userId: account, transactionId: checkout, plan: 'letter', amount: 2365, currency: 'usd',
    intentId: intent!.id, organizationId: org, productId: letter, environment: 'sandbox', orderId: uuid(17) })).toBe('upgraded');
  provider.fetch.mockClear();
  expect(await confirmCheckoutReturn(checkout, account)).toBe('duplicate');
  expect(await confirmCheckoutReturn(checkout, 'another-account')).toBeNull();
  expect(provider.fetch).not.toHaveBeenCalled();
});
