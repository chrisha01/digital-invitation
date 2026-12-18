import { NextResponse, type NextRequest } from 'next/server';
import { readSession, SESSION_COOKIE } from '@/lib/auth';
import { bayadGateCheckoutConfigured, bayadGateConfig } from '@/lib/bayadgate';
import { startBayadGateCheckout } from '@/lib/bayadgate-checkout';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  // Read the cookie from the supplied request, without Next's ambient store.
  const user = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const gate = await rateGate(request, 'checkout', 10, 60_000);
  if (!gate.ok) return gate.response;

  const config = bayadGateConfig();
  if (!config || !bayadGateCheckoutConfigured()) {
    return NextResponse.json({ error: 'Payments are not switched on yet.' }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  if (body?.plan !== 'letter' && body?.plan !== 'suite') {
    return NextResponse.json({ error: 'Choose a paid plan.' }, { status: 409 });
  }
  const result = await startBayadGateCheckout(config, user, body.plan);
  return NextResponse.json('url' in result ? { url: result.url } : { error: result.error },
    { status: result.status, headers: { 'Cache-Control': 'no-store' } });
}
