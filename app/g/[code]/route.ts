import { eventPagesAllowed } from '@/lib/plan-caps';
import { NextResponse } from 'next/server';
import { appOrigin } from '@/lib/app-origin';
import { getPool } from '@/lib/db';
import { guestToken } from '@/lib/guest-token';
import { getInvitation, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  const { code } = await context.params;
  if (!/^[A-Za-z0-9_-]{12}$/.test(code)) return new Response('Guest link not found.', { status: 404 });

  const { rows } = await getPool().query<{ invitation_id: string; guest_id: string }>(
    'select invitation_id, guest_id from guest_link_aliases where code = $1',
    [code],
  );
  const alias = rows[0];
  if (!alias) return new Response('Guest link not found.', { status: 404 });

  const invitation = await getInvitation(alias.invitation_id);
  if (!invitation?.guests.some((guest) => guest.id === alias.guest_id)) {
    return new Response('This guest link is no longer active.', { status: 404 });
  }

  // Never trust the incoming Host header for a redirect: cPanel/Passenger can
  // expose its internal listener (for example 0.0.0.0:3000) as request.url.
  const origin = appOrigin() ?? (
    process.env.NODE_ENV === 'production'
      ? new URL('https://withgatherly.com')
      : new URL(request.url)
  );
  const eventPage = new URL(request.url).searchParams.get('page') === 'event';
  if (eventPage && (!invitation.eventPage?.published || !eventPagesAllowed(await ownerPlan(invitation.ownerId)))) {
    return new Response('Event Page is unavailable.', { status: 404 });
  }
  const destination = new URL(`/${eventPage ? 'event-page' : 'i'}/${encodeURIComponent(alias.invitation_id)}`, origin);
  destination.searchParams.set('g', alias.guest_id);
  destination.searchParams.set('t', await guestToken(alias.invitation_id, alias.guest_id));
  return NextResponse.redirect(destination, {
    status: 307,
    headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });
}
