import { boundCheckout, payableCheckout, polarFetch, verifyCatalog, type PaidPlan, type PolarConfig } from './billing';
import { attachCheckoutId, findCheckoutIntent, releaseCheckoutIntent, reserveCheckoutIntent,
  samePolarConfig, type CheckoutIntent } from './checkout-intents';
const PLAN_CURRENCY = 'usd' as const;

const waiting = { status: 409, error: 'An upgrade is already in progress. Check Account before paying again.' } as const;
const unavailable = { status: 503, error: 'Payments are temporarily unavailable.' } as const;
const uncertain = { status: 502, error: 'We could not confirm checkout. Don’t pay again; check Account or contact support.' } as const;
const safeFailure = { status: 502, error: 'Polar rejected checkout. No new checkout was opened.' } as const;

type Buyer = { id: string; email: string };
function successUrl(config: PolarConfig): string | null {
  try {
    const app = new URL(process.env.APP_URL?.trim() ?? '');
    if (app.username || app.password || app.pathname !== '/' || app.search || app.hash) return null;
    if (app.protocol !== 'https:' && !(config.environment === 'sandbox' && app.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(app.hostname))) return null;
    return `${app.origin}/app/account?paid=1&checkout_id={CHECKOUT_ID}`;
  } catch {
    return null;
  }
}

async function inspect(config: PolarConfig, intent: CheckoutIntent) {
  if (!intent.checkoutId || !samePolarConfig(intent, config)) return null;
  const response = await polarFetch(config, `/checkouts/${intent.checkoutId}`);
  return response.status === 200 ? boundCheckout(await response.json(), config, intent) : null;
}

export async function startPolarCheckout(config: PolarConfig, user: Buyer, plan: PaidPlan, ip: string | null) {
  const callback = successUrl(config);
  if (!callback) return unavailable;
  let awaitingResponse = false;
  try {
    const existing = await findCheckoutIntent(user.id);
    const session = existing ? await inspect(config, existing) : null;
    const terminal = session?.status === 'failed' || session?.status === 'expired';
    if (existing && !terminal && (existing.plan !== plan || session?.status !== 'open')) return waiting;

    const prices = await verifyCatalog(config);
    if (!prices) return unavailable;
    if (existing && !terminal) {
      const checked = payableCheckout(session?.session, config, existing, prices[plan], callback);
      // Verify the intent still exists (e.g. fulfillment could have run during the GETs).
      const current = await findCheckoutIntent(user.id);
      return checked && current?.id === existing.id ? { status: 200, url: checked.url } as const : waiting;
    }

    const reservation = await reserveCheckoutIntent(user.id, plan, config, terminal && existing ? existing.id : null);
    if (!reservation) return { status: 409, error: 'This plan is not an upgrade for your account.' } as const;
    if (!reservation.reserved) return waiting;
    const { intent } = reservation;
    awaitingResponse = true;
    const response = await polarFetch(config, '/checkouts/', {
      products: [intent.productId],
      external_customer_id: user.id,
      customer_email: user.email,
      currency: PLAN_CURRENCY,
      allow_discount_codes: false,
      allow_trial: false,
      ...(ip ? { customer_ip_address: ip } : {}),
      success_url: callback,
      return_url: new URL('/app/account?cancelled=1', callback).href,
      metadata: { user_id: user.id, plan, intent_id: intent.id },
    });
    // 422 is the endpoint's documented validation failure, not an ambiguous 5xx.
    if (response.status === 422) {
      const error = await response.json();
      if (Array.isArray(error?.detail) && error.detail.length && error.detail.every((issue: { loc?: unknown; msg?: unknown; type?: unknown } | null) =>
        issue && Array.isArray(issue.loc) && typeof issue.msg === 'string' && typeof issue.type === 'string')) {
        await releaseCheckoutIntent(intent);
        return safeFailure;
      }
    }
    if (response.status !== 201) return uncertain;
    const raw: unknown = await response.json();
    const bound = boundCheckout(raw, config, intent);
    // Keep even a rejected response's ID if its identity is proven; this lets
    // later attempts re-check it, but never exposes its unvalidated URL.
    if (!bound || !(await attachCheckoutId(intent, bound.id))) return uncertain;
    const checked = payableCheckout(raw, config, intent, prices[plan], callback);
    return checked ? { status: 200, url: checked.url } as const : uncertain;
  } catch {
    // No retries after a POST or an uncertain DB response; the committed intent
    // survives process death and prevents another checkout until reconciliation.
    console.error(awaitingResponse ? 'Polar checkout creation unresolved' : 'Polar checkout verification unavailable');
    return awaitingResponse ? uncertain : unavailable;
  }
}

export async function accountCheckoutStatus(userId: string, config: PolarConfig | null) {
  const intent = await findCheckoutIntent(userId);
  if (!intent || intent.provider !== 'polar') return null;
  if (config) {
    const session = await inspect(config, intent).catch(() => null);
    // Only the checkout POST replaces a terminal reservation, while holding the user lock.
    if (session?.status === 'expired' || session?.status === 'failed') return null;
    return { plan: intent.plan, resumable: session?.status === 'open' };
  }
  return { plan: intent.plan, resumable: false };
}
