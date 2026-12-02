import { NextResponse } from 'next/server';
import { ADMIN_COOKIE, adminCookieOptions, revokeCurrentAdminGrant } from '@/lib/admin-access';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST() {
  const headers = { 'cache-control': 'no-store' };
  let revoked = true;
  try {
    await revokeCurrentAdminGrant();
  } catch {
    revoked = false;
  }
  // Leave no credentials on the device even if database revocation fails.
  const response = revoked ? NextResponse.json({ ok: true }, { headers }) : NextResponse.json({
    ok: false, signedOutLocally: true, error: 'Server-side admin revocation could not be confirmed.',
  }, { status: 503, headers });
  response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 });
  response.cookies.set(ADMIN_COOKIE, '', { ...adminCookieOptions(), maxAge: 0 });
  return response;
}
