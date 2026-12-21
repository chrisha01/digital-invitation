import { NextResponse } from 'next/server';
import { deleteAccountWithToken } from '@/lib/account-settings';
import { rateLimit } from '@/lib/rate-limit';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';

export const dynamic = 'force-dynamic';
const reply = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' },
});

/** The emailed token is a short-lived bearer credential. GET never deletes. */
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  let sameOrigin = false;
  try { sameOrigin = Boolean(origin && host && new URL(origin).host === host); } catch {}
  if (!sameOrigin || !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return reply({ error: 'This request is not allowed.' }, 403);
  }
  if (!(await rateLimit('account-delete-confirm', 300, 15 * 60_000)).ok) {
    return reply({ error: 'Too many attempts. Try again later.' }, 429);
  }
  try {
    const raw = await readMobileInvitationBody(request);
    const body = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
    if (!body || typeof body.token !== 'string' || body.confirm !== 'DELETE') {
      return reply({ error: 'Confirm account deletion.' }, 400);
    }
    const result = await deleteAccountWithToken(body.token);
    return 'error' in result ? reply({ error: result.error }, result.status) : reply({ ok: true });
  } catch {
    return reply({ error: 'Account deletion is temporarily unavailable.' }, 503);
  }
}
