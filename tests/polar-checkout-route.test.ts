import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/checkout/route';
import { readSession } from '@/lib/auth';
import { requestCheckout } from '@/lib/checkout-client';
import { startPolarCheckout } from '@/lib/polar-checkout';

vi.mock('@/lib/auth', () => ({ currentUser: vi.fn(async () => { throw new Error('cookies was called outside a request scope'); }), readSession: vi.fn(), SESSION_COOKIE: 'envelope_session' }));
vi.mock('@/lib/rate-limit', () => ({ rateGate: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/lib/polar-checkout', () => ({ startPolarCheckout: vi.fn() }));

const products = { letter: '00000000-0000-4000-8000-000000000011', suite: '00000000-0000-4000-8000-000000000012' };
const organizationId = '00000000-0000-4000-8000-000000000010';
const buyer = { id: 'user_1', name: 'Test Buyer', email: 'buyer@example.invalid',
  plan: 'note' as const, createdAt: '', emailVerified: true, sessionVersion: '1' };
const request = (plan: string) => new NextRequest('https://gatherly.example.invalid/api/checkout', {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: 'envelope_session=fixture-session' },
  body: JSON.stringify({ plan, amount: 1, userId: 'another-user' }),
});

beforeEach(() => {
  for (const [name, value] of Object.entries({ POLAR_ACCESS_TOKEN: 'fixture', POLAR_WEBHOOK_SECRET: 'fixture',
    POLAR_PRODUCT_LETTER: products.letter, POLAR_PRODUCT_SUITE: products.suite, POLAR_ORGANIZATION_ID: organizationId,
    POLAR_SERVER: 'sandbox', POLAR_CHECKOUT_ENABLED: '1', POLAR_API_BASE: '' })) vi.stubEnv(name, value);
  vi.mocked(readSession).mockResolvedValue(buyer);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

describe('the checkout endpoint', () => {
  it('requires sign-in before starting checkout', async () => {
    vi.mocked(readSession).mockResolvedValue(null);
    expect((await POST(request('letter'))).status).toBe(401);
    expect(startPolarCheckout).not.toHaveBeenCalled();
  });

  it('does not start a session when checkout is switched off', async () => {
    vi.stubEnv('POLAR_CHECKOUT_ENABLED', '0');
    expect((await POST(request('letter'))).status).toBe(503);
    expect(startPolarCheckout).not.toHaveBeenCalled();
  });

  it('does not start a session for a free plan', async () => {
    expect((await POST(request('note'))).status).toBe(409);
    expect(startPolarCheckout).not.toHaveBeenCalled();
  });

  it('starts only for the authenticated buyer and returns a no-store response', async () => {
    const url = 'https://sandbox.polar.sh/checkout/session_fixture';
    vi.mocked(startPolarCheckout).mockResolvedValue({ status: 200, url });
    const response = await POST(request('letter'));
    expect(response.status).toBe(200);
    expect(readSession).toHaveBeenCalledWith('fixture-session');
    expect(await response.json()).toEqual({ url });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(startPolarCheckout).toHaveBeenCalledWith({ environment: 'sandbox', organizationId, products }, buyer, 'letter', null);
  });
});

it.each([409, 502])('keeps the server warning for an unresolved payment (%i)', async (status) => {
  const error = 'An upgrade is already in progress. Check Account before paying again.';
  vi.stubGlobal('fetch', async () => Response.json({ error }, { status }));
  expect(await requestCheckout('letter')).toEqual({ error });
});
