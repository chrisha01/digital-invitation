import { NextResponse } from 'next/server';
import { createResetToken } from '@/lib/auth';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';
import { emailSetup, sendEmail } from '@/lib/email';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * The one-time link goes out by email when a provider is connected. Without one
 * it is only handed back in development: returning it in production would let
 * anyone who knows an address take over that account. The answer never says
 * whether the address has an account.
 */
export async function POST(request: Request) {
  const gate = await rateGate(request, 'reset', 5, 15 * 60 * 1000);
  if (!gate.ok) return gate.response;

  const body = (await request.json().catch(() => null)) as { email?: string; next?: unknown } | null;
  const email = (body?.email ?? '').trim();

  if (!email) {
    return gate.applyCookie(NextResponse.json({ error: 'Enter your email.' }, { status: 400 }));
  }

  const token = await createResetToken(email);
  if (!token) return gate.applyCookie(NextResponse.json({ ok: true }));

  const params = new URLSearchParams({ token });
  const next = safeAuthDestination(body?.next);
  if (next && next !== DEFAULT_AUTH_DESTINATION) params.set('next', next);
  const resetPath = `/reset?${params}`;

  const setup = emailSetup();
  if (setup.provider) {
    try {
      // Never send a one-time token to a host taken from the incoming request.
      const base = new URL(process.env.APP_URL?.trim() || 'https://withgatherly.com');
      if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password) {
        throw new Error('APP_URL must be an HTTP(S) origin without credentials.');
      }
      const link = new URL(resetPath, base.origin).href;
      await sendEmail(setup, {
        to: email.toLowerCase(),
        subject: 'Reset your Gatherly password',
        text: [
          'Someone asked to reset the password for this address on Gatherly.',
          '',
          'Set a new password — the link works once and expires in 30 minutes:',
          link,
          '',
          'If this was not you, ignore this message; your password has not changed.',
        ].join('\n'),
      });
    } catch {
      // Delivery trouble must not tell the caller whether the account exists.
    }
    return gate.applyCookie(NextResponse.json({ ok: true }));
  }

  // Local development has no inbox to check, so the link is handed back here.
  if (process.env.NODE_ENV !== 'production') {
    return gate.applyCookie(
      NextResponse.json({
        ok: true,
        url: resetPath,
      }),
    );
  }

  return gate.applyCookie(NextResponse.json({ ok: true }));
}
