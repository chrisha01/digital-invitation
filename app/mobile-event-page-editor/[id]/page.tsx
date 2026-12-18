import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import EventPageEditor from '@/components/app/EventPageEditor';
import { canManage, isOwner } from '@/lib/access';
import { editorUserForPage } from '@/lib/event-page-editor-auth';
import { eventPageContext } from '@/lib/event-page-context';
import { initialEventPage, isEventBackgroundImage } from '@/lib/event-page';
import { guestFacing } from '@/lib/guest-view';
import { eventPagesAllowed } from '@/lib/plan-caps';
import { getInvitation, isExpiredInvitationDraft, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

export default async function MobileEventPageEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await editorUserForPage(id);
  const inv = await getInvitation(id);
  if (!user || !inv || await isExpiredInvitationDraft(id) || !canManage(inv, user) ||
      !await eventPagesAllowed(await ownerPlan(inv.ownerId))) notFound();
  const initial = inv.eventPage ?? { draft: initialEventPage(inv.event), version: 0 };
  const gift = inv.event.guestInfo;
  return <main className="m-page m-event-page-editor">
    <DesignFonts />
    <EventPageEditor id={id} initial={initial} event={eventPageContext(guestFacing(inv, null))}
      owner={isOwner(inv, user)} embedded
      invitationGift={gift ? {
        note: gift.giftNote, url: gift.registryUrl,
        image: isEventBackgroundImage(gift.registryImage) ? gift.registryImage : undefined,
        gifts: gift.gifts?.map(item => ({ ...item, image: isEventBackgroundImage(item.image) ? item.image : undefined })),
      } : undefined} invitationDetails={{ dressCode: inv.event.dressCode || '',
        parking: inv.event.guestInfo?.parking || '', accessibility: inv.event.guestInfo?.accessibility || '', travel: '' }} />
  </main>;
}
