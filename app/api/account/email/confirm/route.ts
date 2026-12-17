import { NextResponse } from 'next/server';
import { accountError, accountRequest, confirmAccountEmail, getAccountSettings, refreshAccountSession } from '@/lib/account-settings';

export async function POST(request: Request) {
  const auth = await accountRequest(request, true);
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => null) as { token?: unknown } | null;
  if (typeof body?.token !== 'string') return accountError('Invalid or expired link.');
  const result = await confirmAccountEmail(auth.user.id, body.token);
  if ('error' in result) return accountError(result.error, result.status);
  if (result.status === 'verify_new') return NextResponse.json({ status: 'verify_new' });
  const user = await getAccountSettings(auth.user.id);
  return refreshAccountSession(NextResponse.json({ status: 'updated', user }), auth.user.id, result.version);
}
