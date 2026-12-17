import { NextResponse } from 'next/server';
import { accountError, accountRequest, getAccountSettings } from '@/lib/account-settings';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const auth = await accountRequest(request, false);
  if ('response' in auth) return auth.response;
  const user = await getAccountSettings(auth.user.id);
  if (!user) return accountError('Sign in first.', 401);
  return NextResponse.json({ user }, { headers: { 'Cache-Control': 'no-store' } });
}
