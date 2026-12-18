import { NextResponse } from 'next/server';
import { mobileUserFromRequest } from '@/lib/auth';
import { confirmBayadGateCheckoutReturn } from '@/lib/bayadgate-checkout';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };

export async function POST(request: Request) {
  const user = await mobileUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
  const gate = await rateGate(request, 'mobile-checkout-confirm', 20, 60_000);
  if (!gate.ok) return gate.response;
  const body = await request.json().catch(() => null);
  const outcome = await confirmBayadGateCheckoutReturn(body?.intent, user.id);
  return NextResponse.json({ confirmed: outcome !== null }, { headers });
}
