import { NextResponse } from 'next/server';
import {
  createUser,
  issueSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  validateSignup,
} from '@/lib/auth';
import { appOrigin } from '@/lib/app-origin';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';
import { emailSetup } from '@/lib/email';
import { rateGate } from '@/lib/rate-limit';
import { applyDraftClaim } from '@/lib/draft-access';
import { sendVerification } from '@/lib/verify-email';
import { readJsonObject } from '@/lib/bounded-json';

export const dynamic = 'force-dynamic';

/** Making accounts is cheap to script and costly to clear up. */
const SIGNUPS_PER_HOUR = 10;

export async function POST(request: Request) {
  try {
    const gate = await rateGate(request, 'signup', SIGNUPS_PER_HOUR, 60 * 60 * 1000);
    if (!gate.ok) return gate.response;

    const body = await readJsonObject(request, 4096);
    const checked = validateSignup({
      name: typeof body?.name === 'string' ? body.name : '',
      email: typeof body?.email === 'string' ? body.email : '',
      password: typeof body?.password === 'string' ? body.password : '',
    });
    if ('error' in checked) {
      return gate.applyCookie(NextResponse.json({ error: checked.error }, { status: 400 }));
    }
    const next = safeAuthDestination(body?.next, { allowCoHost: true }) ?? DEFAULT_AUTH_DESTINATION;

    const setup = emailSetup();
    const origin = appOrigin();
    const canConfirm = Boolean(setup.provider && origin);
    if (!canConfirm && process.env.NODE_ENV === 'production') {
      return gate.applyCookie(NextResponse.json(
        { error: 'Account verification is temporarily unavailable. Please try again later.' },
        { status: 503 },
      ));
    }

    const user = await createUser(checked.name, checked.email, checked.password, {
      verified: !canConfirm,
    });
    if (!user) {
      return gate.applyCookie(
        NextResponse.json(
          { error: 'That email already has an account. Sign in instead.' },
          { status: 409 },
        ),
      );
    }

    let verification: 'sent' | 'failed' | 'skipped' = 'skipped';
    if (setup.provider && origin) {
      try {
        verification = (await sendVerification(setup, origin, user.email, next)) === 'sent'
          ? 'sent'
          : 'failed';
      } catch (error) {
        console.error('signup: verification email failed:', error instanceof Error ? error.message : error);
        verification = 'failed';
      }
    }

    const response = NextResponse.json({ user, verification }, { status: 201 });
    // Nothing signs in until the address is confirmed; a delivery that failed
    // can be retried from the sign-in page without losing the account.
    if (user.emailVerified) {
      const draftClaim = await applyDraftClaim(request, response, user);
      response.headers.set('x-gatherly-draft-claim', draftClaim);
      response.cookies.set(
        SESSION_COOKIE,
        await issueSession(user.id, user.sessionVersion),
        sessionCookieOptions(),
      );
    }
    return gate.applyCookie(response);
  } catch (error) {
    // Same temporary outage as sign-in: say so rather than failing as a 500.
    console.error('signup: database unavailable:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'We could not reach the account database just now. Please try again shortly.' },
      { status: 503 },
    );
  }
}
