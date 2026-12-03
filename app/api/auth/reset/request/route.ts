import { NextResponse } from 'next/server';
import { createResetToken, revokeResetToken } from '@/lib/auth';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';
import { EmailDeliveryError, emailSetup, sendEmail } from '@/lib/email';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const DELIVERY_TIMEOUT_MS = 5_000;

/** Never return the link or reveal whether the address has an account. */
export async function POST(request: Request) {
  const gate = await rateGate(request, 'reset', 5, 15 * 60 * 1000);
  if (!gate.ok) return gate.response;

  const generic = () => gate.applyCookie(NextResponse.json({ ok: true }));
  const body = (await request.json().catch(() => null)) as { email?: unknown; next?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email) {
    return gate.applyCookie(NextResponse.json({ error: 'Enter your email.' }, { status: 400 }));
  }

  const setup = emailSetup();
  const provider = setup.provider;
  if (!provider) {
    console.warn('password_reset_request_failed', { reason: 'missing_provider' });
    return generic();
  }

  let base: URL;
  try {
    // Never send a one-time token to a host taken from the incoming request.
    base = new URL(process.env.APP_URL?.trim() || 'https://withgatherly.com');
    if (base.protocol !== 'https:' || base.username || base.password) throw new Error();
  } catch {
    console.warn('password_reset_request_failed', { provider, reason: 'invalid_origin' });
    return generic();
  }

  let token: string | null;
  try {
    token = await createResetToken(email);
  } catch {
    console.warn('password_reset_request_failed', { provider, reason: 'token_write_failed' });
    return generic();
  }
  if (!token) return generic();

  const link = new URL('/reset', base.origin);
  link.searchParams.set('token', token);
  const next = safeAuthDestination(body?.next);
  if (next && next !== DEFAULT_AUTH_DESTINATION) link.searchParams.set('next', next);

  try {
    await sendEmail(setup, {
      to: email,
      subject: 'Reset your Gatherly password',
      template: { env: 'RESEND_TEMPLATE_PASSWORD_RESET', variables: { RESET_URL: link.href } },
      text: [
        'Someone asked to reset the password for this address on Gatherly.',
        '',
        'Set a new password — the link works once and expires in 30 minutes:',
        link.href,
        '',
        'If this was not you, ignore this message; your password has not changed.',
      ].join('\n'),
    }, { timeoutMs: DELIVERY_TIMEOUT_MS });
  } catch (error) {
    const reason = error instanceof EmailDeliveryError ? error.reason : 'transport';
    const status = error instanceof EmailDeliveryError ? error.status : undefined;
    console.warn('password_reset_request_failed', { provider, reason, ...(status === undefined ? {} : { status }) });
    // A timeout or connection failure is ambiguous: the provider may have
    // accepted the message before the connection failed, so leave its link usable.
    if (reason === 'rejected') {
      try {
        await revokeResetToken(email, token);
      } catch {
        console.warn('password_reset_request_failed', { provider, reason: 'token_cleanup_failed' });
      }
    }
  }

  return generic();
}
