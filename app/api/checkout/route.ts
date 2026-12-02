import { isIP } from 'node:net';
import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { checkoutConfigured, polarConfig } from '@/lib/billing';
import { startPolarCheckout } from '@/lib/polar-checkout';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const user = await currentUser();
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
