import { NextResponse } from 'next/server';
import { eventEditorUserFromRequest as currentUserFromRequest } from '@/lib/event-page-editor-auth';
import { EventRequestError, listEventRequests, reviewEventRequest, submitEventRequest } from '@/lib/event-page-requests';
import { rateGate } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const json = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store' },
});

function failure(error: unknown) {
  if (error instanceof EventRequestError) return json({ error: error.message }, error.status);
  console.error('Event Page request failed.');
  return json({ error: 'Could not process the request. Please try again.' }, 500);
}

/** Bound JSON before parsing, including requests without a Content-Length. */
async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json') || !request.body) return null;
  if (Number(request.headers.get('content-length')) > 4096) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, value = '';
  try {
    for (;;) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      size += chunk.byteLength;
      if (size > 4096) { await reader.cancel(); return null; }
      value += decoder.decode(chunk, { stream: true });
    }
    value += decoder.decode();
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(request: Request, context: Context) {
  const gate = await rateGate(request, 'event-page-request', 10, 15 * 60 * 1000);
  if (!gate.ok) return gate.response;
  const body = await readBody(request);
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!name || name.length > 120 || email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return gate.applyCookie(json({ error: 'Enter your name and a valid email address.' }, 400));
  }
  try {
    await submitEventRequest((await context.params).id, name, email);
    // The same response is returned for duplicates to avoid exposing guest identities.
    return gate.applyCookie(json({ ok: true }, 202));
  } catch (error) {
    const response = failure(error);
    return gate.applyCookie(response);
  }
}

export async function GET(request: Request, context: Context) {
  const user = await currentUserFromRequest(request);
  if (!user) return json({ error: 'Not found.' }, 404);
  try { return json({ requests: await listEventRequests((await context.params).id, user) }); }
  catch (error) { return failure(error); }
}

export async function PATCH(request: Request, context: Context) {
  const user = await currentUserFromRequest(request);
  if (!user) return json({ error: 'Not found.' }, 404);
  const body = await readBody(request);
  if (typeof body?.requestId !== 'string' || !/^req_[0-9a-f-]{36}$/.test(body.requestId) ||
      (body.action !== 'approve' && body.action !== 'decline')) return json({ error: 'Invalid request.' }, 400);
  try {
    const result = await reviewEventRequest((await context.params).id, body.requestId, body.action, user);
    return json({ request: result });
  } catch (error) { return failure(error); }
}
