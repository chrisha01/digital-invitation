import { NextResponse } from 'next/server';
import { accountError, accountRequest, getAccountSettings, validTimeZone } from '@/lib/account-settings';
import { getPool } from '@/lib/db';

export async function PATCH(request: Request) {
  const auth = await accountRequest(request, true);
  if ('response' in auth) return auth.response;
  const body = await request.json().catch(() => null) as { timeZone?: unknown } | null;
  const timeZone = typeof body?.timeZone === 'string' ? body.timeZone.trim() : '';
  if (!validTimeZone(timeZone)) return accountError('Choose a valid timezone.');
  await getPool().query('update users set time_zone = $2 where id = $1', [auth.user.id, timeZone]);
  return NextResponse.json({ user: await getAccountSettings(auth.user.id) });
}
