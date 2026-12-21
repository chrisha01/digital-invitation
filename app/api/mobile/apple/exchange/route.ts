import { NextResponse } from 'next/server';
import { issueMobileSession, signInWithApple } from '@/lib/auth';
import { encryptAppleToken, exchangeAppleCode, verifyAppleIdentity } from '@/lib/mobile-apple';
import { getPool } from '@/lib/db';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };
export async function POST(request: Request) {
  if (!(await rateLimit('mobile-apple-exchange', 120, 600000)).ok)
    return NextResponse.json({ error: 'Try again later.' }, { status: 429, headers });
  try {
    const body = await readMobileInvitationBody(request) as { code?: unknown; challenge?: unknown; name?: unknown } | null;
    const tokens = await exchangeAppleCode(body?.code);
    const identity = tokens && await verifyAppleIdentity(tokens.identity, body?.challenge);
    if (!identity) return NextResponse.json({ error: 'Apple sign-in expired. Try again.' }, { status: 401, headers });
    const result = await signInWithApple({ ...identity, name: typeof body?.name === 'string' ? body.name : undefined });
    if (!result) return NextResponse.json({ error: 'Could not link this Apple account. Sign in using your existing method or contact support.' }, { status: 409, headers });
    const { user, created } = result;
    const refresh = await encryptAppleToken(tokens!.refresh);
    await getPool().query('update users set apple_refresh_token = $2 where id = $1 and apple_sub = $3', [user.id, refresh, identity.sub]);
    const token = await issueMobileSession(user.id, user.sessionVersion);
    return NextResponse.json({ token, newAccount: created, user: { id: user.id, name: user.name, email: user.email, plan: user.plan } }, { headers });
  } catch {
    return NextResponse.json({ error: 'Apple sign-in is temporarily unavailable.' }, { status: 503, headers });
  }
}
