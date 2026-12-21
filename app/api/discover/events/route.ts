import { NextResponse } from 'next/server';
import { listPublicEvents } from '@/lib/store';
import { rateGate } from '@/lib/rate-limit';
import { moderationActor } from '@/lib/moderation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const gate = await rateGate(request, 'public-event-search', 120, 10 * 60 * 1000);
  if (!gate.ok) return gate.response;

  const params = new URL(request.url).searchParams;
  const city = params.get('city')?.trim().slice(0, 100) || undefined;
  const rawOffset = params.get('offset');
  const offset = rawOffset === null ? 0 : Number(rawOffset);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 10_000) {
    return gate.applyCookie(NextResponse.json(
      { error: 'Choose a valid event list position.' },
      { status: 400, headers: { 'cache-control': 'no-store' } },
    ));
  }
  try {
    const viewer = await moderationActor(request);
    const page = await listPublicEvents(city, offset, viewer?.key);
    return gate.applyCookie(NextResponse.json(page, {
      headers: { 'cache-control': 'no-store' },
    }));
  } catch {
    return gate.applyCookie(NextResponse.json(
      { error: 'Public events are unavailable right now. Please try again.' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    ));
  }
}
