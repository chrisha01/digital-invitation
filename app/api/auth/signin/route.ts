import { NextResponse } from 'next/server';
import { issueSession, SESSION_COOKIE, sessionCookieOptions, verifyUser } from '@/lib/auth';
import { rateGate, rateLimit, tooManyRequests } from '@/lib/rate-limit';
import { applyDraftClaim } from '@/lib/draft-access';

export const dynamic = 'force-dynamic';

/** Ten wrong guesses at one address, or twenty from one caller, per window. */
const WINDOW_MS = 10 * 60 * 1000;
const PER_ADDRESS = 10;
const PER_CALLER = 20;

export async function POST(request: Request) {
  try {
    const gate = await rateGate(request, 'signin', PER_CALLER, WINDOW_MS);
    if (!gate.ok) return gate.response;

    const body = (await request.json().catch(() => null)) as
      | { email?: string; password?: string }
      | null;

    const email = (body?.email ?? '').trim();
    const password = body?.password ?? '';
    if (!email || !password) {
      return gate.applyCookie(
        NextResponse.json({ error: 'Enter your email and password.' }, { status: 400 }),
      );
    }

    const address = rateLimit(`signin:address:${email.toLowerCase()}`, PER_ADDRESS, WINDOW_MS);
    if (!address.ok) {
      return gate.applyCookie(
        NextResponse.json(tooManyRequests(address.retryAfterSeconds), {
          status: 429,
          headers: { 'retry-after': String(address.retryAfterSeconds) },
        }),
      );
    }

    const user = await verifyUser(email, password);
    if (!user) {
      return gate.applyCookie(
        NextResponse.json({ error: 'Email or password is not right.' }, { status: 401 }),
      );
    }

    // The password matched, so naming the address reveals nothing new. The
    // form uses the address to offer another confirmation link.
    if (!user.emailVerified) {
      return gate.applyCookie(
        NextResponse.json(
          {
            error: 'Confirm your email address first. Check your inbox, or send the link again.',
            code: 'unverified',
            email: user.email,
          },
          { status: 403 },
        ),
      );
    }

    const response = NextResponse.json({ user });
    const draftClaim = await applyDraftClaim(request, response, user);
    response.headers.set('x-gatherly-draft-claim', draftClaim);
    response.cookies.set(
      SESSION_COOKIE,
      await issueSession(user.id, user.sessionVersion),
      sessionCookieOptions(),
    );
    return gate.applyCookie(response);
  } catch (error) {
    // An unreachable database is a temporary outage, not a bad password. Answer
    // with something the form can show instead of an opaque 500.
    console.error('signin: database unavailable:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { error: 'We could not reach the account database just now. Please try again shortly.' },
      { status: 503 },
    );
  }
}
