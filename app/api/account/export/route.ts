import { NextResponse } from 'next/server';
import { accountError, accountRequest, getAccountSettings } from '@/lib/account-settings';
import { getPool } from '@/lib/db';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const auth = await accountRequest(request, false);
  if ('response' in auth) return auth.response;
  const user = await getAccountSettings(auth.user.id);
  if (!user) return accountError('Sign in first.', 401);
  const { rows } = await getPool().query<{ document: unknown }>(
    'select document from invitations where owner_id = $1 order by created_at desc', [auth.user.id],
  );
  return NextResponse.json({
    exportedAt: new Date().toISOString(), account: user, ownedInvitations: rows.map((row) => row.document),
  }, { headers: { 'Cache-Control': 'no-store', 'Content-Disposition': 'attachment; filename="gatherly-account.json"' } });
}
