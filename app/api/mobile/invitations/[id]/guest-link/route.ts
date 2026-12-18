import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { guestToken } from '@/lib/guest-token';
import { getInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' };

/** Issue a personal link only to a host managing this invitation. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return NextResponse.json({ error: 'Sign in again to continue.' }, { status: 401, headers });
    const { id } = await context.params;
    const guestId = new URL(request.url).searchParams.get('guestId');
    const invitation = await getInvitation(id);
    if (!guestId || !invitation || !canManage(invitation, user) || !invitation.guests.some(g => g.id === guestId)) {
      return NextResponse.json({ error: 'Guest link not found.' }, { status: 404, headers });
    }
    const query = new URLSearchParams({ g: guestId, t: await guestToken(id, guestId) });
    return NextResponse.json({ path: `/i/${encodeURIComponent(id)}?${query}` }, { headers });
  } catch {
    return NextResponse.json({ error: 'Guest link is temporarily unavailable.' }, { status: 503, headers });
  }
}
