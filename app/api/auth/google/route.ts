import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';
import {
  GOOGLE_STATE_COOKIE,
  googleAuthorizeUrl,
  googleRedirectUri,
  googleSetup,
  sealGoogleState,
} from '@/lib/google';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** The callback is sent to a host we configured, never one from the request. */
function signInInstead(origin: URL, reason: string) {
  const fallback = new URL('/signin', origin.origin);
  fallback.searchParams.set('google', reason);
  return NextResponse.redirect(fallback);
}

export async function GET(request: Request) {
  const gate = await rateGate(request, 'google', 30, 10 * 60 * 1000);
  if (!gate.ok) return gate.response;

  const origin = appOrigin();
  if (!origin) return NextResponse.json({ error: 'Sign-in is misconfigured.' }, { status: 503 });

  const url = new URL(request.url);
  const next =
    safeAuthDestination(url.searchParams.get('next'), { allowCoHost: true }) ??
    DEFAULT_AUTH_DESTINATION;

  const setup = googleSetup();
  if (!setup) return signInInstead(origin, 'unavailable');

  const { state, cookie } = await sealGoogleState(next);
  const response = NextResponse.redirect(
    googleAuthorizeUrl(setup, googleRedirectUri(origin), state),
  );
  response.cookies.set(GOOGLE_STATE_COOKIE, cookie, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/auth/google',
    maxAge: 10 * 60,
    secure: process.env.NODE_ENV === 'production',
  });
  return gate.applyCookie(response);
}
