import { NextResponse } from 'next/server';
import { mobileUserFromRequest } from '@/lib/auth';
import { bayadGateAppOrigin, bayadGateCheckoutConfigured, bayadGateConfig } from '@/lib/bayadgate';
import { startBayadGateCheckout } from '@/lib/bayadgate-checkout';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };

export async function POST(request: Request) {
  const user = await mobileUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
  const gate = await rateGate(request, 'mobile-checkout', 10, 60_000);
  if (!gate.ok) return gate.response;
  const body = await request.json().catch(() => null);
  if (body?.plan !== 'letter' && body?.plan !== 'suite') {
    return NextResponse.json({ error: 'Choose a paid plan.' }, { status: 400, headers });
  }
  const config = bayadGateConfig();
  if (!config || !bayadGateCheckoutConfigured()) {
    return NextResponse.json({ error: 'Payments are temporarily unavailable.' }, { status: 503, headers });
  }
  const result = await startBayadGateCheckout(config, user, body.plan);
  return NextResponse.json('url' in result ? { url: result.url, returnOrigin: bayadGateAppOrigin(config) } : { error: result.error }, { status: result.status, headers });
}
