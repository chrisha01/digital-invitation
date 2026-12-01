import { NextResponse } from 'next/server';
import { polarWebhookSecret, readPaidOrder, isOrderPaid, verifyPolarSignature } from '@/lib/billing';
import { recordPurchase } from '@/lib/purchases';

export const dynamic = 'force-dynamic';

/**
 * Polar's delivery of order events.
 *
 * The body is read as raw text and checked against the endpoint's signing
 * secret before it is parsed: an unsigned request must never be able to hand an
 * account a plan. Only `order.paid` for a product whose amount matches
 * PLAN_PRICES is acted on (lib/billing.ts).
 */
export async function POST(request: Request) {
  const secret = polarWebhookSecret();
  if (!secret) {
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });
  }

  const payload = await request.text();
  const webhookSignature = request.headers.get('webhook-signature');
  if (!webhookSignature || !verifyPolarSignature(payload, webhookSignature, secret)) {
    return NextResponse.json({ error: 'Bad signature' }, { status: 400 });
  }

  let event: unknown;
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Only act on order.paid events for products this build sells.
  if (!isOrderPaid(event)) {
    // Another event type or unpaid order: acknowledge so Polar stops retrying.
    return NextResponse.json({ received: true, applied: false });
  }

  const paid = readPaidOrder(event);
  if (!paid) {
    // Should not happen after isOrderPaid check, but be safe.
    return NextResponse.json({ received: true, applied: false });
  }

  try {
    const outcome = await recordPurchase(paid);
    if (outcome === 'unknown-user') {
      console.error('polar purchase for a missing account:', paid.userId);
    }
    return NextResponse.json({
      received: true,
      applied: outcome === 'upgraded' || outcome === 'recorded',
      outcome,
    });
  } catch (error) {
    // A failure is a 500 so Polar retries; the unique transaction id makes the
    // retry safe even if the transaction partly happened.
    console.error('polar purchase failed:', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Could not record the payment' }, { status: 500 });
  }
}
