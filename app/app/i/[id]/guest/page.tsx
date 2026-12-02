import Link from 'next/link';
import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import GuestView from '@/components/GuestView';
import { canManage } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { guestFacing } from '@/lib/guest-view';
import { getInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function AppGuestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const [{ id }, { from }] = await Promise.all([params, searchParams]);
  const invitationHref = `/app/i/${id}`;
  const editorHref = from === 'editor' ? `${invitationHref}/edit`
    : from === 'full-editor' ? `/create?id=${encodeURIComponent(id)}` : null;
  const guestHref = `${invitationHref}/guest${editorHref ? `?from=${from}` : ''}`;
  const [user, inv] = await Promise.all([
    requireUser(guestHref),
    getInvitation(id),
  ]);
  if (!inv || !canManage(inv, user)) notFound();

  return (
    <div className="m-guest">
      <DesignFonts />
      {editorHref ? (
        <a href={editorHref} className="m-guest-back">Back to editor</a>
      ) : (
        <Link href={invitationHref} className="m-guest-back">‹ Invitation</Link>
      )}
      <GuestView
        inv={guestFacing(inv, null)}
        readOnly={Boolean(editorHref)}
        // The host's preview is not a guest link, so there is nothing out of date.
        viewer={{ guest: null, name: null, token: null, passSvg: null, linkExpired: false }}
      />
    </div>
  );
}
