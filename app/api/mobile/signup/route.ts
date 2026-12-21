import { NextResponse } from 'next/server';
import { createUser, issueMobileSession, validateSignup } from '@/lib/auth';
import { appOrigin } from '@/lib/app-origin';
import { DEFAULT_AUTH_DESTINATION } from '@/lib/auth-destination';
import { emailSetup } from '@/lib/email';
import { rateGate } from '@/lib/rate-limit';
import { sendVerification } from '@/lib/verify-email';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'cache-control': 'private, no-store' };

/** Limit the unauthenticated request before parsing JSON. */
async function readSignup(request: Request): Promise<{ name: string; email: string; password: string } | null> {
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
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const body = value as Record<string, unknown>;
    if (typeof body.name !== 'string' || typeof body.email !== 'string' || typeof body.password !== 'string') return null;
    return { name: body.name, email: body.email, password: body.password };
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
  try {
    // Share the web signup limit across clients.
    const gate = await rateGate(request, 'signup', 10, 60 * 60 * 1000);
    if (!gate.ok) return gate.response;
    const respond = (body: object, status: number) => gate.applyCookie(NextResponse.json(body, { status, headers }));
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return respond({ error: 'Send JSON.' }, 415);
    }
    const body = await readSignup(request);
    if (!body) return respond({ error: 'Enter your name, email and password.' }, 400);
    const checked = validateSignup(body);
    if ('error' in checked) return respond({ error: checked.error }, 400);
    const setup = emailSetup();
    const origin = appOrigin();
    const canConfirm = Boolean(setup.provider && origin);
    if (!canConfirm && process.env.NODE_ENV === 'production') {
      return respond({ error: 'Account verification is temporarily unavailable. Please try again later.' }, 503);
    }
    const user = await createUser(checked.name, checked.email, checked.password, { verified: !canConfirm });
    if (!user) return respond({ error: 'That email already has an account. Sign in instead.' }, 409);

    let verification: 'sent' | 'failed' | 'skipped' = 'skipped';
    if (setup.provider && origin) {
      try {
        verification = await sendVerification(setup, origin, user.email, DEFAULT_AUTH_DESTINATION) === 'sent' ? 'sent' : 'failed';
      } catch { verification = 'failed'; }
    }
    const publicUser = { id: user.id, name: user.name, email: user.email, plan: user.plan };
    if (!user.emailVerified) return respond({ verification, newAccountId: user.id }, 201);
    const token = await issueMobileSession(user.id, user.sessionVersion);
    return respond({ token, user: publicUser, verification, newAccountId: user.id }, 201);
  } catch {
    return NextResponse.json({ error: 'Sign-up is temporarily unavailable. Please try again.' }, { status: 503, headers });
  }
}
