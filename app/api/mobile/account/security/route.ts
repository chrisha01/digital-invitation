import { NextResponse } from 'next/server';
import { accountDeletionBlock, changeAccountPassword, sendAccountAction } from '@/lib/account-settings';
import { forgetUser, issueMobileSession, mobileUserFromRequest } from '@/lib/auth';
import { looksLikeEmail } from '@/lib/email';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { rateLimit } from '@/lib/rate-limit';
import { appOrigin } from '@/lib/app-origin';
import { emailSetup } from '@/lib/email';
import { sendVerification } from '@/lib/verify-email';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'cache-control': 'private, no-store' };
const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers });
const error = (message: string, status: number) => reply({ error: message }, status);

/** Bearer-authenticated requests only. Confirmation links finish on the secure web account page. */
export async function POST(request: Request) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return error('Sign in again to continue.', 401);
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return error('Send JSON.', 415);
    if (!(await rateLimit('mobile-security:' + user.id, 10, 15 * 60_000)).ok) return error('Too many requests. Try again later.', 429);
    const raw = await readMobileInvitationBody(request);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return error('Invalid request.', 400);
    const body = raw as Record<string, unknown>;
    if (body.action === 'password') {
      if (typeof body.currentPassword !== 'string' || typeof body.newPassword !== 'string') return error('Enter both passwords.', 400);
      const result = await changeAccountPassword(user.id, body.currentPassword, body.newPassword);
      if ('error' in result) return error(result.error, result.status);
      forgetUser(user.id);
      return reply({ token: await issueMobileSession(user.id, result.version) });
    }
    if (body.action === 'email') {
      if (!user.emailVerified) return error('Verify your current email first.', 403);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!looksLikeEmail(email) || email.length > 200 || email === user.email) return error('Enter a different valid email.', 400);
      if (!await sendAccountAction(user.id, 'email_current', user.email, email)) return error('Could not send the confirmation email. Try again later.', 503);
      return reply({ ok: true });
    }
    if (body.action === 'delete') {
      const block = await accountDeletionBlock(user.id);
      if (block) return error(block, 409);
      if (!await sendAccountAction(user.id, 'delete', user.email)) return error('Could not send the confirmation email. Try again later.', 503);
      return reply({ ok: true });
    }
    if (body.action === 'verify') {
      if (user.emailVerified) return reply({ ok: true });
      const setup = emailSetup();
      const origin = appOrigin();
      if (!setup.provider || !origin || await sendVerification(setup, origin, user.email, '/app/account') !== 'sent') {
        return error('Could not send the verification email. Try again later.', 503);
      }
      return reply({ ok: true });
    }
    return error('Unknown account action.', 400);
  } catch { return error('Account security is temporarily unavailable.', 503); }
}
