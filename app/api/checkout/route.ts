import { isIP } from 'node:net';
import { NextResponse, type NextRequest } from 'next/server';
import { readSession, SESSION_COOKIE } from '@/lib/auth';
import { checkoutConfigured, polarConfig } from '@/lib/billing';
import { startPolarCheckout } from '@/lib/polar-checkout';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  // Read the cookie from the supplied request, without Next's ambient store.
  const user = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const gate = await rateGate(request, 'checkout', 10, 60_000);
  if (!gate.ok) return gate.response;

  const config = polarConfig();
  if (!config || !checkoutConfigured()) {
    return NextResponse.json({ error: 'Payments are not switched on yet.' }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  if (body?.plan !== 'letter' && body?.plan !== 'suite') {
    return NextResponse.json({ error: 'Choose a paid plan.' }, { status: 409 });
  }
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? request.headers.get('x-real-ip')?.trim();
  const result = await startPolarCheckout(config, user, body.plan, ip && isIP(ip) ? ip : null);
  return NextResponse.json('url' in result ? { url: result.url } : { error: result.error },
    { status: result.status, headers: { 'Cache-Control': 'no-store' } });
}
