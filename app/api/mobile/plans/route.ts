import { NextResponse } from 'next/server';
import { mobileUserFromRequest } from '@/lib/auth';
import { bayadGateCheckoutConfigured, bayadGateConfig } from '@/lib/bayadgate';
import { PLANS } from '@/lib/plans';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };

export async function GET(request: Request) {
  const user = await mobileUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
  const config = bayadGateConfig();
  return NextResponse.json({ plan: user.plan, plans: PLANS, checkoutAvailable: Boolean(config && bayadGateCheckoutConfigured()) }, { headers });
}
