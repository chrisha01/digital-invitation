import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import {
  POLAR_VERSION,
  apiBase,
  checkoutConfigured,
  polarToken,
  productIdForPlan,
} from '@/lib/billing';
import { PLAN_CURRENCY, PLAN_LABELS, paidPlansAbove, planKey } from '@/lib/plan-caps';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * Where Polar sends the buyer back to. APP_URL wins so a proxied deployment
 * returns to its public origin; in development the request's own origin is used.
 */
function appOrigin(request: Request): string {
  const configured = process.env.APP_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

/**
 * The buyer's address, forwarded so Polar can price, tax and prefill the
 * billing country from where they are rather than from this server.
 */
function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip')?.trim() || null;
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const gate = await rateGate(request, 'checkout', 10, 60_000);
  if (!gate.ok) return gate.response;

  if (!checkoutConfigured()) {
    return NextResponse.json(
      {
        error:
          'Payments are not switched on yet. Your plan will be added by hand.',
      },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as { plan?: string } | null;
  const plan = planKey(body?.plan);

  // Only a paid plan above the account's own. A request cannot buy the free
  // plan, cannot re-buy the plan it holds, and cannot name a key nobody sells.
  if (!paidPlansAbove(user.plan).includes(plan)) {
    return NextResponse.json(
      {
        error: `The ${PLAN_LABELS[planKey(user.plan)]} plan does not sell that.`,
      },
      { status: 409 },
    );
  }

  // The plan picks a product; the amount is the product's own price in the
  // dashboard, never a number from the request.
  const productId = productIdForPlan(plan);
  if (!productId) {
    return NextResponse.json(
      { error: 'That plan is not on sale yet. Your plan will be added by hand.' },
      { status: 503 },
    );
  }

  const origin = appOrigin(request);
  const ip = clientIp(request);

  try {
    const response = await fetch(`${apiBase()}/checkouts/`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${polarToken()}`,
        'content-type': 'application/json',
        accept: 'application/json',
        'Polar-Version': POLAR_VERSION,
      },
      body: JSON.stringify({
        products: [productId],
        // The account id, not a Polar customer id: Polar finds or creates the
        // customer by this id and hands the same one back on the order.
        external_customer_id: user.id,
        customer_email: user.email,
        currency: PLAN_CURRENCY,
        ...(ip ? { customer_ip_address: ip } : {}),
        // Polar substitutes the session id, so the return page can confirm the
        // payment itself instead of waiting for the webhook.
        success_url: `${origin}/app/account?paid=1&checkout_id={CHECKOUT_ID}`,
        // Copied onto the order, so the webhook names the account and the plan.
        metadata: { user_id: user.id, plan },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const created = (await response.json().catch(() => null)) as {
      url?: string;
      detail?: unknown;
    } | null;

    if (!response.ok || !created?.url) {
      console.error(
        'polar checkout failed:',
        response.status,
        typeof created?.detail === 'string' ? created.detail : JSON.stringify(created?.detail ?? 'no url'),
      );
      return NextResponse.json(
        { error: 'Checkout could not start. Try again in a moment.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ url: created.url });
  } catch (error) {
    console.error('polar checkout failed:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'Checkout could not start. Try again in a moment.' },
      { status: 502 },
    );
  }
}
