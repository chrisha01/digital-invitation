import { NextResponse } from 'next/server';
import { accountError, accountRequest, sendAccountAction } from '@/lib/account-settings';
import { looksLikeEmail } from '@/lib/email';

export async function POST(request: Request) {
  const auth = await accountRequest(request, true);
  if ('response' in auth) return auth.response;
  if (!auth.user.emailVerified) return accountError('Verify your current email first.', 403);
  const body = await request.json().catch(() => null) as { email?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!looksLikeEmail(email) || email.length > 200 || email === auth.user.email) return accountError('Enter a different valid email.');
  if (!await sendAccountAction(auth.user.id, 'email_current', auth.user.email, email)) {
    return accountError('Could not send the confirmation email. Try again later.', 503);
  }
  return NextResponse.json({ ok: true });
}
