import { createHash, timingSafeEqual } from 'node:crypto';
import type { BayadGatePaidCheckout, CheckoutIntent } from './checkout-intents';
import { PLAN_PRICES, PLAN_PRICES_CONFIRMED } from './plan-caps';

export type BayadGateConfig = {
  mode: 'sandbox' | 'live';
  environment: 'sandbox' | 'production';
  merchantId: string;
  secretKey: string;
};
type Fields = Record<string, unknown>;
function fields(value: unknown): Fields {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Fields : {};
}

// Keep verification available when new checkout is switched off.
export function bayadGateConfig(): BayadGateConfig | null {
  const mode = process.env.BAYADGATE_MODE?.trim();
  const merchantId = process.env.BAYADGATE_MERCHANT_ID?.trim();
  const secretKey = process.env.BAYADGATE_SECRET_KEY?.trim();
  if ((mode !== 'sandbox' && mode !== 'live') || !merchantId ||
      !/^[A-Za-z0-9_.:-]{1,100}$/.test(merchantId) || !secretKey) return null;
  // Sandbox payments grant real account entitlements in the connected database.
  // Never allow them on the production site, including its callback route.
  if (mode === 'sandbox') {
    try {
      const host = new URL(process.env.APP_URL?.trim() ?? '').hostname.toLowerCase();
      if (host === 'withgatherly.com' || host === 'www.withgatherly.com') return null;
    } catch { return null; }
  }
  return { mode, environment: mode === 'live' ? 'production' : 'sandbox', merchantId, secretKey };
}

export function bayadGateAppOrigin(config: BayadGateConfig): string | null {
  try {
    const url = new URL(process.env.APP_URL?.trim() ?? '');
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    if (url.protocol !== 'https:' && !(config.mode === 'sandbox' && url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) return null;
    return url.origin;
  } catch { return null; }
}

export function bayadGateCheckoutConfigured(): boolean {
  const config = bayadGateConfig();
  return process.env.BAYADGATE_CHECKOUT_ENABLED === '1' && !!config && !!bayadGateAppOrigin(config) &&
    PLAN_PRICES_CONFIRMED && (['letter', 'suite'] as const).every(plan =>
      Number.isSafeInteger(PLAN_PRICES[plan]) && PLAN_PRICES[plan] >= 2000 && PLAN_PRICES[plan] <= 2_147_483_647);
}

// BayadGate specifies sorted, unescaped field values and an MD5 digest.
export function bayadGateSign(data: Record<string, string>, secret: string): string {
  const base = Object.keys(data).filter(key => key !== 'sign' && data[key] !== '').sort()
    .map(key => `${key}=${data[key]}`).join('&');
  return createHash('md5').update(`${base}&key=${secret}`, 'utf8').digest('hex');
}
export function verifyBayadGateCallback(data: Record<string, string>, config: BayadGateConfig): boolean {
  const sign = data.sign?.toLowerCase();
  if (!sign || !/^[a-f0-9]{32}$/.test(sign)) return false;
  return timingSafeEqual(Buffer.from(sign, 'hex'), Buffer.from(bayadGateSign(data, config.secretKey), 'hex')) &&
    data.merchant_id === config.merchantId &&
    (config.mode === 'sandbox' ? data.livemode === 'false' : data.livemode === undefined || data.livemode === 'true');
}

export function bayadGateAmount(amount: number): string {
  return `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, '0')}`;
}
export function bayadGateMinorUnits(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = /^(0|[1-9]\d{0,8})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) return null;
  const result = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(result) && result > 0 ? result : null;
}

export async function bayadGatePost(config: BayadGateConfig, endpoint: 'checkout' | 'query_status',
  data: Record<string, string>): Promise<Fields | null> {
  const body = new URLSearchParams({ ...data, sign: bayadGateSign(data, config.secretKey) });
  const response = await fetch(`https://bayadgate.com/api/${endpoint}.php`, {
    method: 'POST', body, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  return fields(await response.json());
}

// A hosted link is a bearer URL. Restrict navigation to the documented host
// and path, preserving the provider's query string exactly.
export function boundBayadGateUrl(reply: Fields | null, config: BayadGateConfig, amount: number, orderId: string): string | null {
  if (!reply || String(reply.status).toLowerCase() !== 'success' ||
      (reply.order_id !== undefined && reply.order_id !== orderId) ||
      (reply.livemode !== undefined && reply.livemode !== (config.mode === 'live')) ||
      (reply.amount !== undefined && bayadGateMinorUnits(reply.amount) !== amount) ||
      (reply.currency !== undefined && reply.currency !== 'PHP')) return null;
  const raw = reply.checkout_url ?? reply.payment_url;
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.hostname !== 'bayadgate.com' || url.port || url.username || url.password || url.hash) return null;
    const hosted = url.pathname === '/checkout/pay' && url.searchParams.size === 2 &&
      /^\d+$/.test(url.searchParams.get('id') ?? '') && /^[A-Za-z0-9_-]+$/.test(url.searchParams.get('k') ?? '');
    const invoice = url.pathname === '/checkout.php' && url.searchParams.size === 1 &&
      url.searchParams.get('invoice') === orderId;
    if (!hosted && !invoice) return null;
    return raw;
  } catch { return null; }
}
export function safeStoredBayadGateUrl(url: string, config: BayadGateConfig, amount: number, orderId: string): string | null {
  return boundBayadGateUrl({ status: 'success', livemode: config.mode === 'live', checkout_url: url }, config, amount, orderId);
}

/** Authenticated lookup binds the order, mode and exact PHP amount to our reservation. */
export function boundBayadGateStatus(reply: Fields | null, config: BayadGateConfig, intent: CheckoutIntent) {
  if (!reply || intent.provider !== 'bayadgate' || intent.environment !== config.environment ||
      intent.merchantId !== config.merchantId || intent.checkoutId !== intent.id || !intent.amount ||
      intent.currency !== 'PHP' || String(reply.status).toUpperCase() !== 'SUCCESS' ||
      reply.order_id !== intent.id || reply.type !== 'DEPOSIT' || reply.currency !== 'PHP' ||
      reply.livemode !== (config.mode === 'live') || bayadGateMinorUnits(reply.amount) !== intent.amount ||
      (reply.merchant_id !== undefined && reply.merchant_id !== config.merchantId)) return null;
  const status = reply.order_status;
  return typeof status === 'string' && ['PENDING', 'SUCCESS', 'FAILED', 'EXPIRED', 'REJECTED'].includes(status) ? status : null;
}
export async function inspectBayadGate(config: BayadGateConfig, intent: CheckoutIntent) {
  if (intent.provider !== 'bayadgate' || intent.environment !== config.environment || intent.merchantId !== config.merchantId) return null;
  const reply = await bayadGatePost(config, 'query_status', { merchant_id: config.merchantId, order_id: intent.id });
  return boundBayadGateStatus(reply, config, intent);
}
export function paidBayadGateCheckout(intent: CheckoutIntent, config: BayadGateConfig): BayadGatePaidCheckout | null {
  if (intent.provider !== 'bayadgate' || intent.environment !== config.environment || intent.merchantId !== config.merchantId ||
      intent.checkoutId !== intent.id || !intent.amount || intent.currency !== 'PHP') return null;
  return { provider: 'bayadgate', transactionId: intent.id, intentId: intent.id, userId: intent.userId,
    plan: intent.plan, amount: intent.amount, currency: 'PHP', environment: intent.environment, merchantId: config.merchantId };
}
