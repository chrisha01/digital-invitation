import { NextResponse } from 'next/server';
import { appleChallenge } from '@/lib/mobile-apple';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
export async function POST() {
  if (!(await rateLimit('mobile-apple-challenge', 300, 600000)).ok)
    return NextResponse.json({ error: 'Try again later.' }, { status: 429 });
  return NextResponse.json(await appleChallenge(), { headers: { 'cache-control': 'private, no-store' } });
}
