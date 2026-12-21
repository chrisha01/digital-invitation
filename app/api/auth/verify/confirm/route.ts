import { NextResponse } from 'next/server';
import {
  confirmEmail,
  issueSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  validatePassword,
} from '@/lib/auth';
import { applyDraftClaim } from '@/lib/draft-access';
import { readJsonObject } from '@/lib/bounded-json';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const gate = await rateGate(request, 'verify-confirm', 20, 10 * 60_000);
  if (!gate.ok) return gate.response;
  const body = await readJsonObject(request, 4096);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!token || token.length > 200) {
    return gate.applyCookie(NextResponse.json({ error: 'That confirmation link is incomplete.' }, { status: 400 }));
  }
  const passwordError = validatePassword(password);
  if (passwordError) return gate.applyCookie(NextResponse.json({ error: passwordError }, { status: 400 }));

  const user = await confirmEmail(token, password);
  if (!user) {
    return gate.applyCookie(NextResponse.json(
      {
        error:
          'That confirmation link has expired or already been used. Sign in to send a new one.',
      },
      { status: 400 },
    ));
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
}
