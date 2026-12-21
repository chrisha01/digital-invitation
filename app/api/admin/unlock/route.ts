import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, adminCookieOptions, unlockAdmin, type AdminUnlockStage } from '@/lib/admin-access';
import { authEmailOrigin } from '@/lib/auth-origin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const MAX_BODY_BYTES = 64;
const noStore = { 'cache-control': 'no-store' };
const connectionErrorCodes = new Set(['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND']);

function unlockErrorKind(stage: AdminUnlockStage, error: unknown, code: unknown) {
  // Match a fixed framework diagnostic, but never print its message or stack.
  if (stage === 'operator-cookies' && error instanceof Error &&
    error.message.includes('called outside a request scope')) return 'request-context';
  if (typeof code === 'string' && connectionErrorCodes.has(code)) return 'db-connection';
  if (stage === 'operator-session' && (code === 'ERR_INVALID_ARG_TYPE' || code === 'ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE')) {
    return 'session-signing';
  }
  return null;
}

function reply(status: number, retryAfter?: number) {
  const headers = new Headers(noStore);
  if (retryAfter !== undefined) headers.set('retry-after', String(retryAfter));
  return new NextResponse(null, { status, headers });
}

async function readCode(request: Request): Promise<string | undefined> {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json' || !request.body) return;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let body = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {});
        return;
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    // Narrow JSON schema: exactly one member; no duplicate keys or coercion.
    return /^[\t\r\n ]*\{[\t\r\n ]*"code"[\t\r\n ]*:[\t\r\n ]*"([0-9]{6})"[\t\r\n ]*\}[\t\r\n ]*$/.exec(body)?.[1];
  } catch {
    return;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request | NextRequest) {
  const origin = authEmailOrigin();
  if (!origin) return reply(404);
  const site = request.headers.get('sec-fetch-site');
  // Next may rebuild Request.url from its internal listener. Use the canonical
  // origin and the Host set by the HTTP server/proxy, never X-Forwarded-Host.
  if (request.headers.get('origin') !== origin || request.headers.get('host') !== new URL(origin).host ||
    (site !== null && site !== 'same-origin')) return reply(403);

  const code = await readCode(request);
  if (!code) return reply(400);
  let stage: AdminUnlockStage = 'operator-check';
  try {
    // Passenger can lose Next's ambient request scope while streaming the body.
    // Use the cookie jar attached to this request, even when it is empty.
    const jar = 'cookies' in request ? request.cookies : undefined;
    const result = await unlockAdmin(code, (nextStage) => { stage = nextStage; }, jar);
    stage = 'response';
    switch (result.status) {
      case 'unlocked': {
        const response = NextResponse.redirect(new URL('/admin', origin), { status: 303, headers: noStore });
        response.cookies.set(ADMIN_COOKIE, result.token, adminCookieOptions());
        return response;
      }
      case 'disabled': return reply(404);
      case 'signed-out':
      case 'rejected': return reply(401);
      case 'forbidden': return reply(403);
      case 'invalid': return reply(400);
      case 'locked': return reply(429, result.retryAfter);
    }
  } catch (error) {
    // Do not log the exception itself: driver details may contain customer or credential data.
    const code = (error as { code?: unknown } | null)?.code;
    const sqlState = typeof code === 'string' && code.length === 5 && /^[0-9FHPX][0-9A-Z]{4}$/.test(code) ? code : null;
    const kind = unlockErrorKind(stage, error, code);
    console.error('admin unlock failed', { stage, sqlState, ...(kind && { kind }) });
    return reply(503);
  }
}
