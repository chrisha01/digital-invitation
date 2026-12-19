import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { dispatchHostPush } from '@/lib/host-push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return NextResponse.json({ error: 'Cron is not configured.' }, { status: 503 });
  const provided = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(provided), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try { return NextResponse.json(await dispatchHostPush()); }
  catch { return NextResponse.json({ error: 'Could not dispatch alerts.' }, { status: 503 }); }
}
