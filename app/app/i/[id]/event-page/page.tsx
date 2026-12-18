import { eventPagesAllowed } from '@/lib/plan-caps';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import EventPageEditor from '@/components/app/EventPageEditor';
import EventPageView from '@/components/EventPageView';
import { canManage, isOwner } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { initialEventPage, isEventBackgroundImage } from '@/lib/event-page';
import { eventPageContext } from '@/lib/event-page-context';
import { guestFacing } from '@/lib/guest-view';
import { getInvitation, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';
export default async function EventPageEditorRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/app/i/${encodeURIComponent(id)}/event-page`);
  const inv = await getInvitation(id);
  if (!inv || !canManage(inv, user)) notFound();
  const canEdit = eventPagesAllowed(await ownerPlan(inv.ownerId));
  if (!canEdit && !inv.eventPage) notFound();
  const initial = inv.eventPage ?? { draft: initialEventPage(inv.event), version: 0 };
  const event = eventPageContext(guestFacing(inv, null));
  const gift = inv.event.guestInfo;
  return <main className="m-page m-event-page-editor">
    <DesignFonts />
    <Link className="m-back" href={`/app/i/${encodeURIComponent(id)}`}>‹ Invitation overview</Link>
    <header className="m-head">
      <p className="m-eyebrow">Event Page</p>
      <h1 className="m-title">Event Page editor</h1>
      <p className="m-sub">Build the guest’s event hub, including the schedule, FAQs and discussion access.</p>
    </header>
    {canEdit ? <EventPageEditor id={id} initial={initial} event={event} owner={isOwner(inv, user)}
      invitationGift={gift ? {
        note: gift.giftNote, url: gift.registryUrl,
        image: isEventBackgroundImage(gift.registryImage) ? gift.registryImage : undefined,
        gifts: gift.gifts?.map(item => ({ ...item, image: isEventBackgroundImage(item.image) ? item.image : undefined })),
      } : undefined} invitationDetails={{
        dressCode: inv.event.dressCode || '', parking: inv.event.guestInfo?.parking || '',
        accessibility: inv.event.guestInfo?.accessibility || '', travel: '',
      }} /> : <>
      <p role="status">Your saved page is read-only on Note. Upgrade to Letter or Suite to restore access.</p>
      <EventPageView config={initial.draft} event={event} preview />
    </>}
  </main>;
}
