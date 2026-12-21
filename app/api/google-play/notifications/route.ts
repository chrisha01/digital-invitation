import { NextResponse } from 'next/server';
import { authorizedPlayPush } from '@/lib/google-pubsub-auth';
import { playConfig, processPlayNotification, revokePlayPurchase } from '@/lib/google-play';

export const dynamic = 'force-dynamic';
const reply = (status: number) => new NextResponse(null, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request) {
  try {
    if (!await authorizedPlayPush(request.headers.get('authorization'))) return reply(401);
    const config = playConfig();
    if (!config) return reply(503);
    if (Number(request.headers.get('content-length') || 0) > 32_768) return reply(413);
    const reader = request.body?.getReader();
    if (!reader) return reply(400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.length;
      if (size > 32_768) { await reader.cancel(); return reply(413); }
      chunks.push(chunk.value);
    }
    const envelope = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { message?: { data?: string } };
    const encoded = envelope.message?.data;
    if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return reply(400);
    const event = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as {
      packageName?: string;
      oneTimeProductNotification?: { notificationType?: number; sku?: string; purchaseToken?: string };
      voidedPurchaseNotification?: { productType?: number; refundType?: number; purchaseToken?: string };
    };
    if (event.packageName !== 'com.withgatherly.mobile') return reply(400);
    const purchase = event.oneTimeProductNotification;
    const voided = event.voidedPurchaseNotification;
    if (voided?.productType === 2 && voided.refundType === 1) await revokePlayPurchase(voided.purchaseToken);
    else if (purchase?.notificationType === 2 && (purchase.sku === config.products.letter || purchase.sku === config.products.suite))
      await revokePlayPurchase(purchase.purchaseToken);
    else if (purchase?.notificationType === 1) await processPlayNotification(config, purchase.sku, purchase.purchaseToken);
    return reply(204);
  } catch {
    // Non-2xx causes Pub/Sub to retry transient failures. Never log tokens.
    return reply(503);
  }
}
