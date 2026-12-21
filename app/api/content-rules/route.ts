import { NextResponse } from 'next/server';
import { acceptContentRules, anonymousRulesAccepted, canUseAnonymousRules, contentRulesActor, CONTENT_RULES_VERSION, hasContentRules, setAnonymousRules } from '@/lib/content-rules';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const reply = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store' },
});

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('invitationId') ?? undefined;
  const actor = await contentRulesActor(request, id);
  if (!actor && await canUseAnonymousRules(request, id)) {
    return reply({ version: CONTENT_RULES_VERSION, accepted: await anonymousRulesAccepted(request) });
  }
  if (!actor) return reply({ error: 'Sign in or open your personal guest link.' }, 401);
  return reply({ version: CONTENT_RULES_VERSION, accepted: await hasContentRules(actor) });
}

export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return reply({ error: 'Send JSON.' }, 415);
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > 1024) return reply({ error: 'Request too large.' }, 413);
  const raw = await request.text();
  if (raw.length > 1024) return reply({ error: 'Request too large.' }, 413);
  let body: { version?: unknown; invitationId?: unknown; accepted?: unknown };
  try { body = JSON.parse(raw); } catch { return reply({ error: 'Invalid request.' }, 400); }
  if (!body || body.version !== CONTENT_RULES_VERSION || body.accepted !== true) return reply({ error: 'Accept the current content rules.' }, 400);
  const actor = await contentRulesActor(request, typeof body.invitationId === 'string' ? body.invitationId : undefined);
  if (!actor && await canUseAnonymousRules(request, typeof body.invitationId === 'string' ? body.invitationId : undefined)) {
    const gate = await rateGate(request, 'anonymous-content-rules', 30, 600_000);
    if (!gate.ok) return gate.response;
    const response = reply({ version: CONTENT_RULES_VERSION, accepted: true });
    await setAnonymousRules(response);
    return gate.applyCookie(response);
  }
  if (!actor) return reply({ error: 'Sign in or open your personal guest link.' }, 401);
  const gate = await rateGate(request, 'content-rules:' + actor, 20, 600_000);
  if (!gate.ok) return gate.response;
  await acceptContentRules(actor);
  return gate.applyCookie(reply({ version: CONTENT_RULES_VERSION, accepted: true }));
}
