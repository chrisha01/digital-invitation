import { NextResponse, type NextRequest } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import {
  issueSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  signInWithGoogle,
} from '@/lib/auth';
import {
  GOOGLE_STATE_COOKIE,
  exchangeGoogleCode,
  fetchGoogleJwks,
  googleRedirectUri,
  googleSetup,
  openGoogleState,
  sameGoogleState,
  verifyGoogleIdToken,
} from '@/lib/google';
import { applyDraftClaim } from '@/lib/draft-access';
import { issueMobileGoogleCode, mobileGoogleTarget } from '@/lib/mobile-google';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const origin = appOrigin();
  if (!origin) return NextResponse.json({ error: 'Sign-in is misconfigured.' }, { status: 503 });
  let mobileTarget: ReturnType<typeof mobileGoogleTarget> = null;

  const handoff = (values: Record<string, string>) => {
    const target = new URL('/auth/google/return', origin.origin);
    target.hash = new URLSearchParams(values).toString();
    const response = NextResponse.redirect(target);
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.cookies.set(GOOGLE_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
    return response;
  };

  // Always drops the state cookie: a callback is single use whether or not the
  // rest of it succeeds.
  const fail = (reason: string) => {
    if (mobileTarget) {
      if (mobileTarget.returnUrl === 'handoff') return handoff({ error: reason });
      const target = new URL(mobileTarget.returnUrl);
      target.searchParams.set('error', reason);
      const response = NextResponse.redirect(target);
      response.cookies.set(GOOGLE_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
      return response;
    }
    const fallback = new URL('/signin', origin.origin);
    fallback.searchParams.set('google', reason);
    const response = NextResponse.redirect(fallback);
    response.cookies.set(GOOGLE_STATE_COOKIE, '', {
      path: '/api/auth/google',
      maxAge: 0,
    });
    return response;
  };

  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const opened = await openGoogleState(request.cookies.get(GOOGLE_STATE_COOKIE)?.value);
  if (!opened || !sameGoogleState(state, opened.state)) return fail('failed');
  mobileTarget = mobileGoogleTarget(opened.next);
  if (!code || !state) return fail('failed');

  const setup = googleSetup();
  if (!setup) return fail('unavailable');

  try {
    const idToken = await exchangeGoogleCode(setup, googleRedirectUri(origin), code);
    if (!idToken) return fail('failed');

    const profile = verifyGoogleIdToken(idToken, {
      clientId: setup.clientId,
      jwks: await fetchGoogleJwks(),
    });
    if (!profile) return fail('failed');

    let created = false;
    const user = await signInWithGoogle(profile, () => { created = true; });
    if (!user) return fail('taken');

    if (mobileTarget) {
      const code = await issueMobileGoogleCode(user, mobileTarget.challenge, created);
      if (mobileTarget.returnUrl === 'handoff') return handoff({ code });
      const target = new URL(mobileTarget.returnUrl);
      target.searchParams.set('code', code);
      const response = NextResponse.redirect(target);
      response.cookies.set(GOOGLE_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
      return response;
    }

    const response = NextResponse.redirect(new URL(opened.next, origin.origin));
    await applyDraftClaim(request, response, user);
    response.cookies.set(
      SESSION_COOKIE,
      await issueSession(user.id, user.sessionVersion),
      sessionCookieOptions(),
    );
    response.cookies.set(GOOGLE_STATE_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
    return response;
  } catch (error) {
    console.error('google: sign-in failed:', error instanceof Error ? error.message : error);
    return fail('failed');
  }
}
