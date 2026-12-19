import { NextResponse } from 'next/server';
import { currentUserFromRequest, mobileUserFromRequest } from '@/lib/auth';
import { hostNotifications, readHostNotifications } from '@/lib/host-notifications';

export const dynamic = 'force-dynamic';

function respond(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'cache-control': 'private, no-store' } });
}

async function notificationUser(request: Request) {
  return request.headers.has('authorization')
    ? mobileUserFromRequest(request)
    : currentUserFromRequest(request);
}

/** Cookie-authenticated writes require a same-origin JSON request. */
function allowedWebWrite(request: Request): boolean {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return false;
  const origin = request.headers.get('origin');
  try {
    const expected = process.env.NODE_ENV === 'development'
      ? request.url : process.env.APP_URL?.trim() || request.url;
    return Boolean(origin && origin === new URL(expected).origin);
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  try {
    const user = await notificationUser(request);
    if (!user) return respond({ error: 'Sign in to see notifications.' }, 401);
    return respond(await hostNotifications(user.id));
  } catch {
    return respond({ error: 'Could not load notifications.' }, 503);
  }
}

export async function PATCH(request: Request) {
  try {
    const bearer = request.headers.has('authorization');
    if (!bearer && !allowedWebWrite(request)) return respond({ error: 'Invalid request origin.' }, 403);
    const user = await notificationUser(request);
    if (!user) return respond({ error: 'Sign in to update notifications.' }, 401);
    const body = await request.json().catch(() => null) as { id?: unknown; all?: unknown } | null;
    const id = typeof body?.id === 'string' && /^notice_[0-9a-f-]{36}$/.test(body.id) ? body.id : undefined;
    if (body?.all !== true && !id) return respond({ error: 'Choose a notification.' }, 400);
    return respond(await readHostNotifications(user.id, body?.all === true ? undefined : id));
  } catch {
    return respond({ error: 'Could not update notifications.' }, 503);
  }
}
