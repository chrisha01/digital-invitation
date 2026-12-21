import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import { GOOGLE_STATE_COOKIE, googleAuthorizeUrl, googleRedirectUri, googleSetup, sealGoogleState } from '@/lib/google';
import { mobileGoogleReturn, validChallenge } from '@/lib/mobile-google';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const gate = await rateGate(request, 'mobile-google-authorize', 30, 10 * 60_000);
  if (!gate.ok) return gate.response;
  const origin = appOrigin(); const setup = googleSetup();
  const params = new URL(request.url).searchParams;
  const challenge = params.get('challenge');
  const rawReturn = params.get('return');
  const returnUrl = rawReturn === 'handoff' ? 'handoff' : mobileGoogleReturn(rawReturn);
  if (!origin || !setup || !validChallenge(challenge) || !returnUrl) {
    return NextResponse.json({ error: 'Google sign-in is unavailable.' }, { status: 400 });
  }
  const target = '/api/mobile/google/complete?' + new URLSearchParams({ challenge, return: returnUrl });
  const { state, cookie } = await sealGoogleState(target);
  const response = NextResponse.redirect(googleAuthorizeUrl(setup, googleRedirectUri(origin), state));
  response.cookies.set(GOOGLE_STATE_COOKIE, cookie, { httpOnly: true, sameSite: 'lax', path: '/api/auth/google',
    maxAge: 600, secure: process.env.NODE_ENV === 'production' });
  return gate.applyCookie(response);
}
