import { NextResponse } from 'next/server';
import { createHash, randomBytes } from 'node:crypto';
import { mobileUserFromRequest } from '@/lib/auth';
import { getPool } from '@/lib/db';

export const dynamic = 'force-dynamic';
const respond = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store' },
});

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
async function update(request: Request, remove: boolean) {
  const body = await request.json().catch(() => null) as { token?: unknown; removalKey?: unknown } | null;
  const token = body?.token;
  if (typeof token !== 'string' || !/^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]{10,200}\]$/.test(token)) {
    return respond({ error: 'Invalid push token.' }, 400);
  }
  if (remove) {
    if (typeof body?.removalKey !== 'string' || !/^[a-f0-9]{64}$/.test(body.removalKey)) {
      return respond({ error: 'Invalid removal key.' }, 400);
    }
    // The device can unregister even after its account session has expired.
    await getPool().query('delete from host_push_devices where token = $1 and removal_key_hash = $2',
      [token, hash(body.removalKey)]);
    return respond({ ok: true });
  }
  const user = await mobileUserFromRequest(request);
  if (!user) return respond({ error: 'Sign in to manage phone alerts.' }, 401);
  const removalKey = randomBytes(32).toString('hex');
  await getPool().query(`insert into host_push_devices (token, user_id, removal_key_hash) values ($1, $2, $3)
    on conflict (token) do update set user_id = excluded.user_id,
      removal_key_hash = excluded.removal_key_hash, updated_at = now()`, [token, user.id, hash(removalKey)]);
  return respond({ ok: true, removalKey });
}

export async function POST(request: Request) {
  try { return await update(request, false); } catch { return respond({ error: 'Could not enable phone alerts.' }, 503); }
}
export async function DELETE(request: Request) {
  try { return await update(request, true); } catch { return respond({ error: 'Could not disable phone alerts.' }, 503); }
}
