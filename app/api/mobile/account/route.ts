import { NextResponse } from 'next/server';
import { getAccountSettings, validTimeZone } from '@/lib/account-settings';
import { forgetUser, mobileUserFromRequest } from '@/lib/auth';
import { getPool } from '@/lib/db';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { rateLimit } from '@/lib/rate-limit';
import { planCap } from '@/lib/plan-caps';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };
const error = (message: string, status: number) => NextResponse.json({ error: message }, { status, headers });

export async function GET(request: Request) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return error('Sign in again to continue.', 401);
    const [settings, count] = await Promise.all([
      getAccountSettings(user.id),
      getPool().query<{ total: number }>('select count(*)::int as total from invitations where owner_id = $1', [user.id]),
    ]);
    return settings ? NextResponse.json({ settings, plan: user.plan, usage: { used: count.rows[0].total, limit: planCap(user.plan) } }, { headers }) : error('Account not found.', 404);
  } catch { return error('Account settings are temporarily unavailable.', 503); }
}

export async function PATCH(request: Request) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return error('Sign in again to continue.', 401);
    if (!(await rateLimit('mobile-account:' + user.id, 20, 15 * 60_000)).ok) return error('Too many changes. Try again later.', 429);
    const body = await readMobileInvitationBody(request);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return error('Invalid settings.', 400);
    const input = body as Record<string, unknown>;
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const timeZone = typeof input.timeZone === 'string' ? input.timeZone.trim() : '';
    if (!name || name.length > 60) return error('Enter a name of up to 60 characters.', 400);
    if (!validTimeZone(timeZone)) return error('Choose a valid time zone.', 400);
    await getPool().query('update users set name = $2, time_zone = $3 where id = $1', [user.id, name, timeZone]);
    forgetUser(user.id);
    return NextResponse.json({ settings: await getAccountSettings(user.id), plan: user.plan }, { headers });
  } catch { return error('Could not save account settings right now.', 503); }
}
