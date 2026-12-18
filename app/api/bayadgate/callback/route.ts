import { bayadGateConfig, bayadGateMinorUnits, inspectBayadGate, paidBayadGateCheckout, verifyBayadGateCallback } from '@/lib/bayadgate';
import { findCheckoutIntentById } from '@/lib/checkout-intents';
import { isPolarCheckoutId } from '@/lib/polar-ids';
import { hasBayadGateIntentReceipt, recordPurchase } from '@/lib/purchases';

export const dynamic = 'force-dynamic';
const reply = (body: string, status: number) => new Response(body, {
  status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
});

// Bound the unauthenticated body before decoding or verifying its signature.
async function readForm(request: Request): Promise<Record<string, string> | null> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/x-www-form-urlencoded')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    const params = new URLSearchParams(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    const data: Record<string, string> = Object.create(null);
    for (const [key, value] of params) {
      if (!/^[a-zA-Z0-9_]{1,64}$/.test(key) || Object.hasOwn(data, key)) return null;
      data[key] = value;
    }
    return data;
  } finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
  const config = bayadGateConfig();
  if (!config) return reply('Unavailable', 503);
  try {
    const data = await readForm(request);
    if (!data || !verifyBayadGateCallback(data, config)) return reply('Sign Error', 400);
    // Refund and payout notifications must never grant an upgrade.
    if (data.event || data.status !== '5') return reply('SUCCESS', 200);
    if (!isPolarCheckoutId(data.order_id) || data.order_id !== data.order_id.toLowerCase()) return reply('Invalid order', 400);
    const amount = bayadGateMinorUnits(data.amount);
    if (!amount) return reply('Invalid amount', 400);
    const intent = await findCheckoutIntentById(data.order_id);
    if (!intent) {
      if (await hasBayadGateIntentReceipt(data.order_id, amount)) return reply('SUCCESS', 200);
      return reply('Unknown order', 409);
    }
    if (intent.amount !== amount || intent.provider !== 'bayadgate' || intent.merchantId !== config.merchantId ||
        intent.environment !== config.environment) return reply('Order mismatch', 400);
    // The signed callback is followed by a server-side status lookup. A redirect
    // or a callback alone cannot grant a plan.
    if (await inspectBayadGate(config, intent) !== 'SUCCESS') return reply('Verification pending', 503);
    const paid = paidBayadGateCheckout(intent, config);
    if (!paid) return reply('Order mismatch', 400);
    const outcome = await recordPurchase(paid);
    if (outcome === 'unmatched' || outcome === 'unknown-user') return reply('Reconciliation required', 409);
    return reply('SUCCESS', 200);
  } catch {
    console.error('BayadGate callback could not be recorded');
    return reply('Unavailable', 503);
  }
}
