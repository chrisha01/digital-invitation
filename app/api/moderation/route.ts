import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db';
import { blockModerationSubject, moderationActor, moderationReasons, moderationSubject, submitModerationReport, type ModerationTarget } from '@/lib/moderation';
import { rateGate } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const reply = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { 'cache-control': 'private, no-store', vary: 'Cookie, Authorization, X-Gatherly-Guest-Id, X-Gatherly-Guest-Token' },
});
const targets: string[] = ['event', 'comment', 'photo', 'moment'];
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(v);

export async function GET(request: Request) {
  const actor = await moderationActor(request, new URL(request.url).searchParams.get('invitationId') ?? undefined);
  if (!actor) return reply({ error: 'Sign in to manage blocked accounts.' }, 401);
  const { rows } = await getPool().query<{ id: string; label: string }>(
    'select id, label from moderation_blocks where blocker_key = $1 order by created_at desc limit 500', [actor.key],
  );
  return reply({ blocks: rows });
}

export async function POST(request: Request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return reply({ error: 'Send JSON.' }, 415);
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > 8192) return reply({ error: 'Request too large.' }, 413);
  const raw = await request.text();
  if (raw.length > 8192) return reply({ error: 'Request too large.' }, 413);
  let body: Record<string, unknown> | null;
  try { body = JSON.parse(raw); } catch { return reply({ error: 'Invalid JSON.' }, 400); }
  if (!body || typeof body !== 'object') return reply({ error: 'Invalid request.' }, 400);
  const invitationId = validId(body.invitationId) ? body.invitationId : undefined;
  const actor = await moderationActor(request, invitationId);
  if (!actor) return reply({ error: 'Sign in or open your personal guest link.' }, 401);
  const gate = await rateGate(request, 'moderation:' + actor.key, 30, 600_000);
  if (!gate.ok) return gate.response;
  if (body.action === 'unblock' && validId(body.blockId)) {
    await getPool().query('delete from moderation_blocks where id::text = $1 and blocker_key = $2', [body.blockId, actor.key]);
    return gate.applyCookie(reply({ ok: true }));
  }
  if ((body.action !== 'report' && body.action !== 'block') || !invitationId ||
      typeof body.targetType !== 'string' || !targets.includes(body.targetType) || !validId(body.targetId)) {
    return reply({ error: 'Invalid moderation action.' }, 400);
  }
  const reason = body.reason;
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  if (body.action === 'report' && (typeof reason !== 'string' || !moderationReasons.some(r => r === reason) || details.length > 1000)) {
    return reply({ error: 'Choose a reason and keep details under 1,000 characters.' }, 400);
  }
  const type = body.targetType as ModerationTarget;
  const subject = await moderationSubject(actor, type, invitationId, body.targetId);
  if (!subject) return reply({ error: 'This item is unavailable or belongs to you.' }, 404);
  if (body.action === 'report') {
    await submitModerationReport(actor.key, subject.key, type, invitationId, body.targetId, reason as string, details);
  } else {
    const blockId = await blockModerationSubject(actor.key, subject.key, subject.label);
    return gate.applyCookie(reply({ ok: true, blockId }));
  }
  return gate.applyCookie(reply({ ok: true }));
}
