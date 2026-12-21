import { NextResponse } from 'next/server';
import { issueMobileSession, readSession } from '@/lib/auth';
import { openMobileGoogleCode } from '@/lib/mobile-google';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };
export async function POST(request: Request) {
  const gate = (await rateLimit('mobile-google-exchange', 120, 10 * 60_000));
  if (!gate.ok) return NextResponse.json({ error: 'Try again later.' }, { status: 429, headers });
  const body = await readMobileInvitationBody(request) as { code?: unknown; verifier?: unknown } | null;
  const result = await openMobileGoogleCode(body?.code, body?.verifier);
  if (!result) return NextResponse.json({ error: 'Google sign-in expired. Try again.' }, { status: 401, headers });
  const token = await issueMobileSession(result.id, result.version);
  const user = await readSession(token, { mobile: true, fresh: true });
  if (!user) return NextResponse.json({ error: 'Sign in again.' }, { status: 401, headers });
  return NextResponse.json({ token, newAccount: result.created, user: { id: user.id, name: user.name, email: user.email, plan: user.plan } }, { headers });
}
