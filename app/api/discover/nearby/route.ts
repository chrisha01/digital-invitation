import { NextResponse } from 'next/server';
import { listNearbyPublicEvents } from '@/lib/store';
import { rateGate } from '@/lib/rate-limit';
import { moderationActor } from '@/lib/moderation';
import { readJsonObject } from '@/lib/bounded-json';

export const dynamic = 'force-dynamic';

const SEARCHES_PER_WINDOW = 60;
const WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  const gate = await rateGate(request, 'nearby-event-search', SEARCHES_PER_WINDOW, WINDOW_MS);
  if (!gate.ok) return gate.response;

  const body = await readJsonObject(request, 1024);
  const latitude = body?.latitude;
  const longitude = body?.longitude;
  const radiusKm = body?.radiusKm ?? 30;
  if (
    typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
    typeof radiusKm !== 'number' || !Number.isFinite(radiusKm) || radiusKm < 1 || radiusKm > 30
  ) {
    return gate.applyCookie(NextResponse.json(
      { error: 'Choose a valid location and a search radius up to 30 km.' },
      { status: 400, headers: { 'cache-control': 'no-store' } },
    ));
  }

  try {
    // Coordinates are used for this query only; the request body is never stored
    // or included in logs. The public response deliberately contains no point.
    const viewer = await moderationActor(request);
    const events = await listNearbyPublicEvents(latitude, longitude, radiusKm, viewer?.key);
    return gate.applyCookie(NextResponse.json({ events }, {
      headers: { 'cache-control': 'no-store' },
    }));
  } catch {
    return gate.applyCookie(NextResponse.json(
      { error: 'Nearby events are unavailable right now. Please try again.' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    ));
  }
}
