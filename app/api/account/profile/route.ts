import { NextResponse } from 'next/server';
import { accountError, accountRequest, getAccountSettings } from '@/lib/account-settings';
import { forgetUser } from '@/lib/auth';
import { getPool } from '@/lib/db';

export async function PATCH(request: Request) {
  const auth = await accountRequest(request, true);
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => null) as { name?: unknown } | null;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 60) return accountError('Enter a name of up to 60 characters.');
  await getPool().query('update users set name = $2 where id = $1', [auth.user.id, name]);
  forgetUser(auth.user.id);
  return NextResponse.json({ user: await getAccountSettings(auth.user.id) });
}
