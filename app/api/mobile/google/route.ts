import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import { googleSetup } from '@/lib/google';
import { challengeFor, mobileGoogleReturn, newMobileGoogleVerifier } from '@/lib/mobile-google';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store' };
export async function POST(request: Request) {
  const gate = await rateGate(request, 'mobile-google-start', 30, 10 * 60_000);
  if (!gate.ok) return gate.response;
  const origin = appOrigin();
  if (!origin || !googleSetup()) return NextResponse.json({ error: 'Google sign-in is unavailable right now.' }, { status: 503, headers });
  const body = await readMobileInvitationBody(request) as { returnUrl?: unknown; handoff?: unknown } | null;
  const returnUrl = body?.handoff === true ? 'handoff' : mobileGoogleReturn(body?.returnUrl);
  if (!returnUrl) return NextResponse.json({ error: 'Unsupported app return address.' }, { status: 400, headers });
  const verifier = newMobileGoogleVerifier();
  const url = new URL('/api/mobile/google/authorize', origin.origin);
  url.searchParams.set('challenge', challengeFor(verifier));
  url.searchParams.set('return', returnUrl);
  return gate.applyCookie(NextResponse.json({ verifier, url: url.href }, { headers }));
}
