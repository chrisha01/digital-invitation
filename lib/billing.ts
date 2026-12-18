import { Webhook } from 'standardwebhooks';
import { isPolarCheckoutId } from './polar-ids';
import { type PlanKey } from './plan-caps';

// Outstanding Polar checkouts must be verified against their original USD
// catalog, even after the public price list switches to PHP.
const PLAN_CURRENCY = 'usd';
const PLAN_PRICES = { note: 0, letter: 2365, suite: 7869 } as const;

export const POLAR_VERSION = '2026-10';
export type PaidPlan = 'letter' | 'suite';
type Environment = 'sandbox' | 'production';
export type PolarConfig = {
  environment: Environment;
  organizationId: string;
  products: Record<PaidPlan, string>;
};
export type PaidCheckout = {
  transactionId: string;
  userId: string;
  plan: PaidPlan;
  /** In minor units, before tax. */
  amount: number;
  currency: string;
  intentId: string;
  organizationId: string;
  productId: string;
  orderId: string;
  environment: Environment;
};

type Fields = Record<string, unknown>;
function fields(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : {};
}
function uuid(value: unknown): string | null {
  return isPolarCheckoutId(value) ? value.toLowerCase() : null;
}

export function productIdForPlan(plan: PlanKey): string | null {
  return uuid(plan === 'letter' ? process.env.POLAR_PRODUCT_LETTER?.trim()
    : plan === 'suite' ? process.env.POLAR_PRODUCT_SUITE?.trim() : undefined);
}
export function planForProductId(productId: string | null): PaidPlan | null {
  const letter = productIdForPlan('letter');
  const suite = productIdForPlan('suite');
  if (!letter || !suite || letter === suite) return null;
  return productId === letter ? 'letter' : productId === suite ? 'suite' : null;
}
export function polarWebhookSecret(): string {
  return process.env.POLAR_WEBHOOK_SECRET?.trim() || '';
}

/** The off switch stops starting/resuming payments, not delivery of existing orders. */
export function polarConfig(): PolarConfig | null {
  const environment = process.env.POLAR_SERVER?.trim();
  const organizationId = uuid(process.env.POLAR_ORGANIZATION_ID?.trim());
  const letter = productIdForPlan('letter');
  const suite = productIdForPlan('suite');
  if ((environment !== 'production' && environment !== 'sandbox') || !organizationId ||
      !letter || !suite || letter === suite || process.env.POLAR_API_BASE?.trim() ||
      new Set([organizationId, letter, suite]).size !== 3 ||
      !process.env.POLAR_ACCESS_TOKEN?.trim() || !polarWebhookSecret()) return null;
  return { environment, organizationId, products: { letter, suite } };
}
export function checkoutConfigured(): boolean {
  return process.env.POLAR_CHECKOUT_ENABLED === '1' && polarConfig() !== null;
}
export function apiBase(config: PolarConfig): string {
  return config.environment === 'sandbox' ? 'https://sandbox-api.polar.sh/v1' : 'https://api.polar.sh/v1';
}
export function polarFetch(config: PolarConfig, path: string, body?: Fields): Promise<Response> {
  return fetch(`${apiBase(config)}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      authorization: `Bearer ${process.env.POLAR_ACCESS_TOKEN?.trim()}`,
      accept: 'application/json',
      ...(body ? { 'content-type': 'application/json' } : {}),
      'Polar-Version': POLAR_VERSION,
    },
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
    cache: 'no-store',
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function fixedPrice(value: unknown, productId: string, amount: number): string | null {
  const price = fields(value);
  return price.product_id === productId && price.is_archived === false && price.source === 'catalog' &&
    price.amount_type === 'fixed' && price.price_currency === PLAN_CURRENCY &&
    price.price_amount === amount && (price.tax_behavior === null || price.tax_behavior === 'exclusive') ? uuid(price.id) : null;
}
function soleFixedPrice(values: unknown, productId: string, amount: number): string | null {
  if (!Array.isArray(values)) return null;
  // Do not allow a second selectable price, even if the default has the right amount.
  const active = values.filter((p) => fields(p).is_archived !== true);
  return active.length === 1 ? fixedPrice(active[0], productId, amount) : null;
}
function productPrice(value: unknown, config: PolarConfig, plan: PaidPlan): string | null {
  const product = fields(value);
  const productId = config.products[plan];
  if (product.id !== productId || product.organization_id !== config.organizationId ||
      product.is_archived !== false || product.is_recurring !== false ||
      product.recurring_interval !== null || product.recurring_interval_count !== null) return null;
  return soleFixedPrice(product.prices, productId, PLAN_PRICES[plan]);
}
export async function verifyCatalog(config: PolarConfig): Promise<Record<PaidPlan, string> | null> {
  const [letter, suite] = await Promise.all((['letter', 'suite'] as const).map(async (plan) => {
    const response = await polarFetch(config, `/products/${config.products[plan]}`);
    return response.status === 200 ? productPrice(await response.json(), config, plan) : null;
  }));
  return letter && suite && letter !== suite ? { letter, suite } : null;
}

export type CheckoutBinding = { id: string; userId: string; plan: PaidPlan; checkoutId: string | null };

/** Verify the identity independently of totals so only a bound terminal status can release a reservation. */
export function boundCheckout(value: unknown, config: PolarConfig, binding: CheckoutBinding) {
  const session = fields(value);
  const id = uuid(session.id);
  const metadata = fields(session.metadata);
  if (!id || (binding.checkoutId && binding.checkoutId !== id) ||
      session.organization_id !== config.organizationId || session.product_id !== config.products[binding.plan] ||
      session.external_customer_id !== binding.userId || metadata.user_id !== binding.userId ||
      metadata.plan !== binding.plan || metadata.intent_id !== binding.id) return null;
  return { id, session, status: session.status };
}
function totalMatches(net: number, tax: unknown, total: unknown): boolean {
  return typeof tax === 'number' && Number.isSafeInteger(tax) && tax >= 0 && total === net + tax;
}
export function payableCheckout(value: unknown, config: PolarConfig, binding: CheckoutBinding,
  expectedPriceId: string, successUrl: string): { id: string; url: string } | null {
  const bound = boundCheckout(value, config, binding);
  if (!bound || bound.status !== 'open') return null;
  const { id, session } = bound;
  const { plan } = binding;
  const amount = PLAN_PRICES[plan];
  const productId = config.products[plan];
  if (session.currency !== PLAN_CURRENCY || session.amount !== amount || session.net_amount !== amount ||
      session.allow_discount_codes !== false || session.discount_id !== null || session.discount_amount !== 0 ||
      session.allow_trial !== false || session.active_trial_interval !== null ||
      session.is_payment_required !== true || session.is_free_product_price !== false ||
      session.success_url !== successUrl.replace('{CHECKOUT_ID}', id) ||
      typeof session.expires_at !== 'string' || !(Date.parse(session.expires_at) > Date.now())) return null;
  if (session.tax_behavior !== null && session.tax_behavior !== 'exclusive') return null;
  if (session.tax_amount === null ? session.total_amount !== amount
    : session.tax_behavior !== 'exclusive' || !totalMatches(amount, session.tax_amount, session.total_amount)) return null;
  if (!Array.isArray(session.products) || session.products.length !== 1 ||
      productPrice(session.products[0], config, plan) !== expectedPriceId ||
      productPrice(session.product, config, plan) !== expectedPriceId) return null;
  // The documented map can be null and product_price is deprecated/nullable;
  // the selected product's sole catalog price is always checked above.
  if (session.prices !== null && (Object.keys(fields(session.prices)).length !== 1 ||
      soleFixedPrice(fields(session.prices)[productId], productId, amount) !== expectedPriceId)) return null;
  if (session.product_price !== null && fixedPrice(session.product_price, productId, amount) !== expectedPriceId) return null;
  const front = config.environment === 'sandbox' ? 'https://sandbox.polar.sh' : 'https://polar.sh';
  if (typeof session.client_secret !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(session.client_secret) ||
      session.url !== `${front}/checkout/${session.client_secret}`) return null;
  return { id, url: session.url };
}

export function readPaidOrder(value: unknown, config: PolarConfig): PaidCheckout | null {
  const order = fields(value);
  const metadata = fields(order.metadata);
  const customer = fields(order.customer);
  const product = fields(order.product);
  const transactionId = uuid(order.checkout_id);
  const orderId = uuid(order.id);
  const intentId = uuid(metadata.intent_id);
  const userId = metadata.user_id;
  const plan = metadata.plan;
  if (!transactionId || !orderId || !intentId || typeof userId !== 'string' || !userId || userId.trim() !== userId ||
      (plan !== 'letter' && plan !== 'suite') || customer.external_id !== userId ||
      customer.organization_id !== config.organizationId || product.organization_id !== config.organizationId ||
      order.product_id !== config.products[plan] || product.id !== order.product_id || product.is_recurring !== false ||
      order.subscription_id !== null || order.status !== 'paid' || order.paid !== true ||
      order.currency !== PLAN_CURRENCY || order.discount_id !== null || order.discount_amount !== 0 ||
      order.refunded_amount !== 0 || order.refunded_tax_amount !== 0) return null;
  const amount = PLAN_PRICES[plan];
  if (order.subtotal_amount !== amount || order.net_amount !== amount || !totalMatches(amount, order.tax_amount, order.total_amount)) return null;
  return { transactionId, userId, plan, amount, currency: PLAN_CURRENCY, intentId, orderId,
    organizationId: config.organizationId, productId: config.products[plan], environment: config.environment };
}

/** Fulfill only a versioned paid-order envelope, never a bare order or order.created. */
export function readOrderPaid(event: unknown, config: PolarConfig): PaidCheckout | null {
  const envelope = fields(event);
  return envelope.type === 'order.paid' && envelope.api_version === POLAR_VERSION
    ? readPaidOrder(envelope.data, config) : null;
}

export async function fetchOrderForCheckout(config: PolarConfig, id: string): Promise<PaidCheckout | null> {
  const params = new URLSearchParams({ checkout_id: id, organization_id: config.organizationId, limit: '2' });
  const response = await polarFetch(config, `/orders/?${params}`);
  if (response.status !== 200) return null;
  const result = fields(await response.json());
  if (!Array.isArray(result.items) || result.items.length !== 1 || fields(result.pagination).total_count !== 1) return null;
  const paid = readPaidOrder(result.items[0], config);
  return paid?.transactionId === id ? paid : null;
}

/** Verify Standard Webhooks, also trying Polar's legacy UTF-8 secret scheme. */
export function verifyPolarSignature(
  body: string | Uint8Array,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
): boolean {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature || !/^\d+$/.test(timestamp)) return false;
  const webhooksHeaders = {
    'webhook-id': id,
    'webhook-timestamp': timestamp,
    'webhook-signature': signature,
  };
  for (const format of ['base64', 'raw'] as const) {
    try {
      // Modern endpoint secrets are whsec_<base64>. Older ones use every
      // UTF-8 byte of the original whsec_ string, including the prefix.
      const webhook = format === 'raw'
        ? new Webhook(Buffer.from(secret, 'utf8'), { format: 'raw' })
        : new Webhook(secret);
      webhook.verify(body, webhooksHeaders, { jsonParse: false });
      return true;
    } catch {
      // Try the other supported key scheme, then fail closed.
    }
  }
  return false;
}
