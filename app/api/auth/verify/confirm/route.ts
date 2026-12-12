import { NextResponse } from 'next/server';
import {
  confirmEmail,
  issueSession,
  SESSION_COOKIE,
  sessionCookieOptions,
} from '@/lib/auth';
import { applyDraftClaim } from '@/lib/draft-access';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!token) {
    return NextResponse.json({ error: 'That confirmation link is incomplete.' }, { status: 400 });
  }

  const user = await confirmEmail(token);
  if (!user) {
    return NextResponse.json(
      {
        error:
          'That confirmation link has expired or already been used. Sign in to send a new one.',
      },
      { status: 400 },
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
  return response;
}
