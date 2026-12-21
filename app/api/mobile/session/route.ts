import { NextResponse } from 'next/server';
import { issueMobileSession, mobileUserFromRequest, verifyUser } from '@/lib/auth';
import { rateGate, rateLimit, tooManyRequests } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'cache-control': 'private, no-store' };
const publicUser = (user: NonNullable<Awaited<ReturnType<typeof mobileUserFromRequest>>>) => ({
  id: user.id, name: user.name, email: user.email, plan: user.plan,
});

/** Bound unauthenticated input before decoding it. */
async function readLoginBody(request: Request): Promise<{ email?: unknown; password?: unknown } | null> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function GET(request: Request) {
  try {
    const user = await mobileUserFromRequest(request);
    return user ? NextResponse.json({ user: publicUser(user) }, { headers })
      : NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
  } catch {
    return NextResponse.json({ error: 'Session verification is temporarily unavailable.' }, { status: 503, headers });
  }
}

export async function POST(request: Request) {
  try {
    const gate = await rateGate(request, 'signin', 20, 10 * 60 * 1000);
    if (!gate.ok) return gate.response;
    const respond = (body: unknown, status: number, extra?: Record<string, string>) =>
      gate.applyCookie(NextResponse.json(body, { status, headers: { ...headers, ...extra } }));
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return respond({ error: 'Send JSON.' }, 415);
    }
    const body = await readLoginBody(request);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!email || email.length > 200 || !password || password.length > 200) {
      return respond({ error: 'Enter your email and password.' }, 400);
    }
    const address = (await rateLimit(`signin:address:${email}`, 10, 10 * 60 * 1000));
    if (!address.ok) return respond(tooManyRequests(address.retryAfterSeconds), 429, {
      'retry-after': String(address.retryAfterSeconds),
    });
    const user = await verifyUser(email, password);
    if (!user) return respond({ error: 'Email or password is not right.' }, 401);
    if (!user.emailVerified) return respond({ error: 'Confirm your email on the Gatherly website first.' }, 403);
    return respond({ token: await issueMobileSession(user.id, user.sessionVersion), user: publicUser(user) }, 200);
  } catch {
    return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503, headers });
  }
}
