import { eventPagesAllowed } from '@/lib/plan-caps';
import { cookies } from 'next/headers';
import QRCode from 'qrcode';
import GuestView from '@/components/GuestView';
import { passCode } from '@/lib/checkin';
import { guestFacing } from '@/lib/guest-view';
import { guestToken, readReplyCookie, REPLY_COOKIE, verifyGuestToken } from '@/lib/guest-token';
import { guestCameraUrl } from '@/lib/camera-integration';
import { isConfirmedAttendee } from '@/lib/rsvp-status';
import { notFound } from 'next/navigation';
import { canManage } from '@/lib/access';
import { currentUserFromRequest } from '@/lib/auth';
import { hasDraftAccess } from '@/lib/draft-access';
import type { Invitation } from '@/lib/types';
import { ownerPlan } from '@/lib/store';

/**
 * The guest card for one invitation, with whatever its link proves.
 *
 * Kept out of page.tsx so the route tests can read the viewer this resolves
 * without rendering the client card; a page may only export its own entry
 * points, and Next type-checks that.
 */
export async function GuestCard({
  invitation,
  id,
  g,
  t,
  startAtDetails = false,
}: {
  invitation: Invitation;
  id: string;
  g?: string;
  t?: string;
  startAtDetails?: boolean;
}) {
  const cookieJar = await cookies();
  const cookieHeader = cookieJar.getAll().map(({ name, value }) => `${name}=${value}`).join('; ');
  const request = new Request('http://localhost', { headers: { cookie: cookieHeader } });
  // Explicit personal links take precedence, including invalid ones. Only a
  // generic URL may use the personal proof retained in this browser.
  const resume = g === undefined && t === undefined
    ? readReplyCookie(cookieJar.get(REPLY_COOKIE)?.value)
    : null;
  const linkedId = resume?.id ?? g;
  const proof = resume?.token ?? t;
  const linked = linkedId ? invitation.guests.find((candidate) => candidate.id === linkedId) ?? null : null;
  const guest = linked && (await verifyGuestToken(id, linked.id, proof)) ? linked : null;
  if (invitation.settings.visibility === 'private' && !guest) {
    const user = await currentUserFromRequest(request);
    const draftOwner = await hasDraftAccess(request, id);
    if (!canManage(invitation, user) && !draftOwner) notFound();
  }
  const proofToken = guest ? await guestToken(id, guest.id) : null;
  const eventPageHref = invitation.eventPage?.published && eventPagesAllowed(await ownerPlan(invitation.ownerId))
    ? `/event-page/${encodeURIComponent(id)}${guest && proofToken ? '?' + new URLSearchParams({ g: guest.id, t: proofToken }) : ''}`
    : undefined;
  const cameraUrl = await guestCameraUrl(id);

  // The door team scans this pass; the code also works typed in by hand.
  let passSvg: string | null = null;
  if (guest && isConfirmedAttendee(guest)) {
    try {
      passSvg = await QRCode.toString(passCode(invitation.id, guest.id), {
        type: 'svg',
        margin: 1,
        width: 220,
        errorCorrectionLevel: 'M',
        color: { dark: '#1a1a1a', light: '#ffffff' },
      });
    } catch {
      passSvg = null;
    }
  }

  return (
    <GuestView
      inv={guestFacing(
        invitation,
        guest,
        invitation.settings.visibility === 'private' && guest && proofToken
          ? { guestId: guest.id, token: proofToken }
          : undefined,
      )}
      // Moments links are independent bearer links. Don't publish one from an
      // invite-only event until camera access can use the same guest proof.
      cameraUrl={invitation.settings.visibility === 'private' ? null : cameraUrl}
      eventPageHref={eventPageHref}
      startAtDetails={startAtDetails}
      viewer={{
        guest,
        // A name taken from an unproved id is not printed anywhere: the page
        // says the link is out of date instead.
        name: guest?.name ?? null,
        token: proofToken,
        passSvg,
        // A personal link that names a guest but cannot prove it: a signature
        // from before a secret change, or a name since removed from the list.
        linkExpired: Boolean(g) && !guest,
      }}
    />
  );
}
