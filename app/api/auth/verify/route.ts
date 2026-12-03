import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';
import { emailSetup } from '@/lib/email';
import { rateGate } from '@/lib/rate-limit';
import { sendVerification } from '@/lib/verify-email';

export const dynamic = 'force-dynamic';

/** Never return the link or reveal whether the address has an account. */
export async function POST(request: Request) {
  const gate = await rateGate(request, 'verify', 10, 15 * 60 * 1000);
  if (!gate.ok) return gate.response;

  const generic = () => gate.applyCookie(NextResponse.json({ ok: true }));
  const body = (await request.json().catch(() => null)) as
    | { email?: unknown; next?: unknown }
    | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email) {
    return gate.applyCookie(NextResponse.json({ error: 'Enter your email.' }, { status: 400 }));
  }

  const setup = emailSetup();
  const origin = appOrigin();
  if (!setup.provider || !origin) return generic();

  const next = safeAuthDestination(body?.next, { allowCoHost: true }) ?? DEFAULT_AUTH_DESTINATION;
  try {
    await sendVerification(setup, origin, email, next);
  } catch {
    // The same answer either way: saying a write failed would name the address.
    console.warn('email_verification_request_failed', { reason: 'token_write_failed' });
  }
  return generic();
}
