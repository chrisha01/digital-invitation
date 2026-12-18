import { NextResponse } from 'next/server';
import { issueMobileSession, readSession, SESSION_COOKIE } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'cache-control': 'private, no-store' };

/** Exchange a same-origin web sign-in in the guest editor for a native session. */
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  try {
    if (!origin || !host || new URL(origin).host !== host ||
      !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return NextResponse.json({ error: 'Request not allowed.' }, { status: 403, headers });
    }
    const cookie = request.headers.get('cookie')?.split(';').map(part => part.trim())
      .find(part => part.startsWith(SESSION_COOKIE + '='))?.slice(SESSION_COOKIE.length + 1);
    const user = await readSession(cookie, { fresh: true });
    if (!user || !user.emailVerified) return NextResponse.json({ error: 'Sign in first.' }, { status: 401, headers });
    const token = await issueMobileSession(user.id, user.sessionVersion);
    const response = NextResponse.json({ token }, { headers });
    response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    return response;
  } catch { return NextResponse.json({ error: 'Session handoff is unavailable.' }, { status: 503, headers }); }
}
