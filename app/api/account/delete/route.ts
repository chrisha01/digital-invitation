import { NextResponse } from 'next/server';
import { accountDeletionBlock, accountError, accountRequest, deleteAccount, sendAccountAction } from '@/lib/account-settings';
import { SESSION_COOKIE } from '@/lib/auth';

export async function POST(request: Request) {
  const auth = await accountRequest(request, true);
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => null) as { token?: unknown; confirm?: unknown } | null;
  if (!body) return accountError('Invalid request.');
  if (body.token === undefined && body.confirm === undefined) {
    const block = await accountDeletionBlock(auth.user.id);
    if (block) return accountError(block, 409);
    if (!await sendAccountAction(auth.user.id, 'delete', auth.user.email)) {
      return accountError('Could not send the confirmation email. Try again later.', 503);
    }
    return NextResponse.json({ ok: true });
  }
  if (typeof body.token !== 'string' || body.confirm !== 'DELETE') return accountError('Confirm account deletion.');
  const result = await deleteAccount(auth.user.id, body.token);
  if ('error' in result) return accountError(result.error, result.status);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
  return response;
}
