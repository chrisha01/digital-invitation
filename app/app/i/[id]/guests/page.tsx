import { cookies, headers } from 'next/headers';
import { notFound } from 'next/navigation';
import AnonymousDraftGuestManager from '@/components/app/AnonymousDraftGuestManager';
import AppGuestManager from '@/components/app/AppGuestManager';
import { canManage } from '@/lib/access';
import { readSession, requireUser, SESSION_COOKIE } from '@/lib/auth';
import { hasDraftAccess } from '@/lib/draft-access';
import { guestTokens } from '@/lib/guest-token';
import { getInvitation, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function AppGuestsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cookieJar = await cookies();
  const cookieHeader = cookieJar.getAll().map(({ name, value }) => `${name}=${value}`).join('; ');
  const draftRequest = new Request('http://localhost', { headers: { cookie: cookieHeader } });
  const [user, inv] = await Promise.all([
    readSession(cookieJar.get(SESSION_COOKIE)?.value),
    getInvitation(id),
  ]);
  // Check the draft proof independently of login: signing in does not claim a
  // draft, so the owner may still manage it from the same browser afterward.
  const draftAccess = Boolean(inv && !inv.ownerId && await hasDraftAccess(draftRequest, id));
  if (!user && !draftAccess) await requireUser(`/app/i/${id}/guests`);
  if (!inv || (!canManage(inv, user) && !draftAccess)) notFound();

  // The server assigns short, stable codes; the client never mints guest links.
  const guestLinks = await guestTokens(
    inv.id,
    inv.guests.map((guest) => guest.id),
  );
  const headerList = await headers();
  const host = headerList.get('host');
  const proto = headerList.get('x-forwarded-proto') ?? 'http';
  const origin = host ? `${proto}://${host}` : '';

  // The owner's plan, the same one the guest routes enforce: the screen stops
  // offering the form at the ceiling instead of waiting for a 403.
  const plan = await ownerPlan(inv.ownerId);
  return draftAccess ? (
    <AnonymousDraftGuestManager invitation={inv} guestLinks={guestLinks} />
  ) : (
    <AppGuestManager initial={inv} plan={plan} guestLinks={guestLinks} origin={origin} />
  );
}
