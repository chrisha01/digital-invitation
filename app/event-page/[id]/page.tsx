import { eventPagesAllowed } from '@/lib/plan-caps';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import EventPageView from '@/components/EventPageView';
import GuestDiscussion from '@/components/GuestDiscussion';
import EventPageRequestForm from '@/components/EventPageRequestForm';
import EventPageRecapRefresh from '@/components/EventPageRecapRefresh';
import { canManage } from '@/lib/access';
import { currentUser } from '@/lib/auth';
import { eventPageContext } from '@/lib/event-page-context';
import { invitedEventPageConfig, publicEventPageConfig } from '@/lib/event-page-access';
import { eventPageThemeStyle } from '@/lib/event-page-themes';
import eventStyles from '@/components/EventPageView.module.css';
import { guestFacing } from '@/lib/guest-view';
import { guestToken, verifyGuestToken } from '@/lib/guest-token';
import { getInvitation, ownerPlan } from '@/lib/store';
import { moderationExcluded } from '@/lib/moderation';
import ModerationActions from '@/components/ModerationActions';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

export default async function PublishedEventPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ g?: string; t?: string }>;
}) {
  const [{ id }, { g, t }] = await Promise.all([params, searchParams]);
  const inv = await getInvitation(id);
  if (!inv?.eventPage?.published || !eventPagesAllowed(await ownerPlan(inv.ownerId))) notFound();
  const candidate = g ? inv.guests.find(guest => guest.id === g) : null;
  const guest = candidate && await verifyGuestToken(id, candidate.id, t) ? candidate : null;
  const user = await currentUser();
  const host = !guest && canManage(inv, user);
  const published = inv.eventPage.published;
  if (published.visibility !== 'public' && !guest && !host) notFound();
  const viewerKey = guest ? 'guest:' + guest.id : user ? 'user:' + user.id : undefined;
  const ownerKey = inv.ownerId ? 'user:' + inv.ownerId : undefined;
  if (!host && (await moderationExcluded('event', id, [{ id, subject: ownerKey }], viewerKey)).has(id)) notFound();
  const excludedPhotos = await moderationExcluded('photo', id,
    (published.gallery ?? []).map(photo => ({ id: photo.id, subject: ownerKey })), host ? undefined : viewerKey);
  const startsAt = inv.event.startsAt ? new Date(inv.event.startsAt).getTime() : NaN;
  const requestsOpen = published.visibility === 'public' && published.allowRequests === true &&
    (!Number.isFinite(startsAt) || startsAt > Date.now());
  const token = guest ? await guestToken(id, guest.id) : null;
  const proof = guest && token ? { guestId: guest.id, token } : undefined;
  const query = new URLSearchParams({ view: 'details' });
  if (proof) { query.set('g', proof.guestId); query.set('t', proof.token); }
  const d = inv.guestDiscussion;
  const canDiscuss = proof && d?.enabled && d.invitedGuestIds.includes(proof.guestId) && !d.blockedGuestIds.includes(proof.guestId);
  const backgroundImage = published.customBackground?.image;
  const imageParams = new URLSearchParams();
  if (proof) { imageParams.set('g', proof.guestId); imageParams.set('t', proof.token); }
  const assetUrl = (slot: string) =>
    `/api/event-pages/${encodeURIComponent(id)}/assets/${encodeURIComponent(slot)}${imageParams.size ? '?' + imageParams : ''}`;
  const viewerImage = backgroundImage
    ? `/api/event-pages/${encodeURIComponent(id)}/background${imageParams.size ? '?' + imageParams : ''}` : undefined;
  const fullContext = eventPageContext(guestFacing(inv, guest, proof));
  // A public Event Page shares only the information explicitly entered for it.
  // Invitation artwork and exact venue details remain behind the invitation.
  const publicViewer = published.visibility === 'public' && !guest && !host;
  const safeCover = publicViewer &&
    (published.cover === 'card' || published.cover === 'backdrop')
    ? { ...publicEventPageConfig(published), cover: 'theme' as const }
    : publicViewer ? publicEventPageConfig(published) : invitedEventPageConfig(published);
  const locationHidden = safeCover.hiddenSections?.includes('location');
  const context = published.visibility === 'public'
    ? { ...fullContext, location: locationHidden ? '' : published.publicArea ?? '', address: '', host: published.publicHost ?? '',
      cardImage: null, backdropImage: null, updates: safeCover.showUpdates ? fullContext.updates : [] }
    : { ...fullContext, location: locationHidden ? '' : fullContext.location, address: locationHidden ? '' : fullContext.address,
      updates: safeCover.showUpdates ? fullContext.updates : [],
      cardImage: safeCover.cover === 'card' ? fullContext.cardImage : null,
      backdropImage: safeCover.cover === 'backdrop' ? fullContext.backdropImage : null };
  // Keep the scheduled recap out of the published payload until the event ends.
  const endTime = inv.event.endsAt ? Date.parse(inv.event.endsAt) : NaN;
  const validEnd = Number.isFinite(endTime) && (!Number.isFinite(startsAt) || endTime > startsAt);
  const recapPending = Boolean(safeCover.recap?.enabled && validEnd && Date.now() < endTime);
  const { recap, ...withoutRecap } = safeCover;
  const timedCover = validEnd && Date.now() >= endTime ? safeCover : withoutRecap;
  // Uploaded assets are served through the published page's access rules.
  const pageConfig = {
    ...timedCover,
    ...(safeCover.customBackground && viewerImage ? { customBackground: {
      ...safeCover.customBackground, image: viewerImage,
    } } : {}),
    ...(safeCover.registry ? { registry: { ...safeCover.registry,
      links: safeCover.registry.links.map(link => ({
        ...link, ...(link.image ? { image: assetUrl(`registry-${link.id}`) } : {}),
      })),
    } } : {}),
    ...(safeCover.gallery ? { gallery: safeCover.gallery.filter(item => !excludedPhotos.has(item.id)).map(item => ({
      ...item, image: assetUrl(`gallery-${item.id}`),
    })) } : {}),
  };
  return <main className={`m-page ${eventStyles.published}`} style={eventPageThemeStyle(
    inv.eventPage.published.background, inv.eventPage.published.customBackground, viewerImage
  )}>
    <DesignFonts />
    {recapPending && <EventPageRecapRefresh endsAt={inv.event.endsAt} />}
    {(guest || host) && <Link href={`/i/${encodeURIComponent(id)}?${query}`} className="m-back">‹ Invitation</Link>}
    {publicViewer && <ModerationActions invitationId={id} targetType="event" targetId={id} signedIn={Boolean(user)} />}
    <EventPageView config={pageConfig} backgroundImage={viewerImage} event={context}
      moderation={{ invitationId: id, access: proof ?? undefined, signedIn: Boolean(user) }}
      invitationHref={guest || host ? `/i/${encodeURIComponent(id)}?${query}` : undefined}
      requestForm={requestsOpen && !guest && !host
        ? <EventPageRequestForm id={id} /> : undefined}
      discussion={canDiscuss ? <GuestDiscussion invitationId={id} access={proof} /> : undefined} />
  </main>;
}
