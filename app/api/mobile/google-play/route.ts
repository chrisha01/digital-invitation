import { NextResponse } from 'next/server';
import { mobileUserFromRequest } from '@/lib/auth';
import { registerPlayAccount, playConfig, verifyPlayPurchase } from '@/lib/google-play';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });

export async function GET(request: Request) {
  const user = await mobileUserFromRequest(request);
  if (!user) return reply({ error: 'Sign in again to continue.' }, 401);
  const config = playConfig();
  if (!config) return reply({ error: 'Google Play purchases are not configured.' }, 503);
  try { return reply({ products: config.products, accountId: await registerPlayAccount(config, user.id) }); }
  catch { return reply({ error: 'Google Play purchases are temporarily unavailable.' }, 503); }
}

export async function POST(request: Request) {
  const user = await mobileUserFromRequest(request);
  if (!user) return reply({ error: 'Sign in again to continue.' }, 401);
  const gate = await rateGate(request, 'google-play-verify', 20, 60_000);
  if (!gate.ok) return gate.response;
  const config = playConfig();
  if (!config) return reply({ error: 'Google Play purchases are not configured.' }, 503);
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 8192) return reply({ error: 'Invalid purchase.' }, 400);
  const body = await request.json().catch(() => null);
  try {
    const outcome = await verifyPlayPurchase(config, user.id, body?.productId, body?.purchaseToken);
    return outcome === 'confirmed' ? reply({ confirmed: true }) : reply({ error: 'Purchase could not be verified.' }, 400);
  } catch {
    // Never log purchase tokens, credentials, or upstream response bodies.
    return reply({ error: 'Purchase verification is temporarily unavailable. Try restoring purchases.' }, 503);
  }
}
