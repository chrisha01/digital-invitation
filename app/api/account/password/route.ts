import { NextResponse } from 'next/server';
import { accountError, accountRequest, changeAccountPassword, refreshAccountSession } from '@/lib/account-settings';

export async function POST(request: Request) {
  const auth = await accountRequest(request, true);
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => null) as { currentPassword?: unknown; newPassword?: unknown } | null;
  if (typeof body?.currentPassword !== 'string' || typeof body.newPassword !== 'string') return accountError('Enter both passwords.');
  const result = await changeAccountPassword(auth.user.id, body.currentPassword, body.newPassword);
  if ('error' in result) return accountError(result.error, result.status);
  return refreshAccountSession(NextResponse.json({ ok: true }), auth.user.id, result.version);
}
