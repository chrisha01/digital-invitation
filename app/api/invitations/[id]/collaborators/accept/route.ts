import { NextResponse } from 'next/server';
import { currentUserFromRequest } from '@/lib/auth';
import { acceptCoHostGrant } from '@/lib/co-host-grants';
import { readCoHostToken } from '@/lib/co-host-token';

export const dynamic = 'force-dynamic';

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 415 });
  }
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const verified = typeof body?.token === 'string' ? await readCoHostToken(id, body.token) : null;
  if (!verified || !(await acceptCoHostGrant(id, user, verified.nonce, verified.expiresAt))) {
    return NextResponse.json({
      error: 'This invite is unavailable for this account. Sign in with the address it was sent to, or ask the owner for a new link.',
    }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
