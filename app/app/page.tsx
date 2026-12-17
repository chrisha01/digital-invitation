import { Suspense } from 'react';
import Link from 'next/link';
import BrandMark from '@/components/BrandMark';
import { IconLabel } from '@/components/GatherlyIcon';
import InvitationCard from '@/components/InvitationCard';
import InvitationListSkeleton from '@/components/app/InvitationListSkeleton';
import DeleteInvitationButton from '@/components/DeleteInvitationButton';
import RefreshDraftList from '@/components/app/RefreshDraftList';
import { requireUser } from '@/lib/auth';
import { myInvitations, type MyInvitation } from '@/lib/my-invitations';
import { formatWhen } from '@/lib/dates';
import { buildInvitation } from '@/lib/defaults';

export const dynamic = 'force-dynamic';

export default async function AppHomePage() {
  const user = await requireUser('/app');

  return (
    <main className="m-page m-page-invitations">
      <header className="m-head m-invitations-head">
        <Link href="/" className="brand m-brand" aria-label="Gatherly home">
          <BrandMark />
        </Link>
        <div className="m-invitations-title-row">
          <h1 className="m-title">Your invitations</h1>
          <Link className="btn btn-primary" href="/app/create"><IconLabel name="plus">New invitation</IconLabel></Link>
        </div>
      </header>

      <Suspense fallback={<InvitationListSkeleton />}>
        <InvitationList userId={user.id} />
      </Suspense>
    </main>
  );
}

async function InvitationList({ userId }: { userId: string }) {
  const saved = await myInvitations(userId);
  const now = Date.now();
  // Nearest first, then the archive newest-first.
  const invitations = [...saved].sort((a, b) => {
    const at = new Date(a.startsAt).getTime() || 0;
    const bt = new Date(b.startsAt).getTime() || 0;
    const aUp = at >= now;
    const bUp = bt >= now;
    if (aUp !== bUp) return aUp ? -1 : 1;
    return aUp ? at - bt : bt - at;
  });

  const owned = invitations.filter((item) => item.role === 'owner');
  const coHosted = invitations.filter((item) => item.role === 'co-host');

  return (
    <>
      <RefreshDraftList ids={invitations.map((item) => item.id)} />
      {owned.length === 0 && coHosted.length === 0 ? (
        <div className="m-empty">
          <h2>No invitations yet</h2>
          <p>Pick a design or start with a blank card.</p>
        </div>
      ) : null}
      {owned.length > 0 && (
        <section className="m-panel">
          <h2>Created by you</h2>
          <InvitationGroups items={owned} allowDelete />
        </section>
      )}
      {coHosted.length > 0 && (
        <section className="m-panel">
          <h2>Co‑hosted invitations</h2>
          <InvitationGroups items={coHosted} />
        </section>
      )}
    </>
  );
}

function InvitationGroups({ items, allowDelete = false }: { items: MyInvitation[]; allowDelete?: boolean }) {
  const now = Date.now();
  const hasDate = (item: MyInvitation) => Number.isFinite(Date.parse(item.startsAt));
  // No scheduled date and no guests means this invitation is still being set up.
  const isDraft = (item: MyInvitation) => !hasDate(item) && item.guestCount === 0;
  const groups = [
    { label: 'Upcoming', items: items.filter((item) => hasDate(item) && Date.parse(item.startsAt) >= now) },
    { label: 'Drafts', items: items.filter(isDraft) },
    { label: 'Date not set', items: items.filter((item) => !hasDate(item) && !isDraft(item)) },
    { label: 'Past', items: items.filter((item) => {
      const time = Date.parse(item.startsAt);
      return hasDate(item) && time < now;
    }) },
  ].filter((group) => group.items.length > 0);

  return (
    <div className="m-invitation-periods">
      {groups.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <h3 className="m-eyebrow">{group.label}</h3>
          <ul className="m-list">
            {group.items.map((item) => {
              const draft = isDraft(item);
              const awaitingReply = Math.max(0, item.guestCount - item.repliedCount);
              const artwork = buildInvitation(item.designSlug);
              artwork.card.drift = null;
              const updated = new Date(item.updatedAt);
              const updatedLabel = Number.isNaN(updated.getTime())
                ? 'Recently saved'
                : `Updated ${updated.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;

              return (
                <li key={item.id} className="m-card">
                  <Link href={`/app/i/${item.id}`} className="m-card-link">
                    <span
                      className="m-card-thumb"
                      aria-hidden="true"
                    >
                      <InvitationCard inv={{ designSlug: item.designSlug, card: artwork.card }} />
                    </span>
                    <span className="m-card-content">
                      <span className="m-card-title">{item.title}</span>
                      {item.role === 'co-host' ? (
                        <span className="m-meta">{item.ownerName ? `Co-host · Owner: ${item.ownerName}` : 'Co-host · Owner name unavailable'}</span>
                      ) : null}
                      <span className={draft ? 'm-card-draft-status' : 'm-card-when'}>
                        {draft ? `Draft · ${updatedLabel}` : formatWhen(item.startsAt)}
                      </span>
                      {item.location ? <span className="m-card-where">{item.location}</span> : null}
                      <span className="m-counts">
                        {item.guestCount ? (
                          <>
                            <span>{item.guestCount} {item.guestCount === 1 ? 'guest' : 'guests'}</span>
                            <span className="m-dot">·</span>
                            <span>{item.yesCount} attending</span>
                            {awaitingReply ? (
                              <>
                                <span className="m-dot">·</span>
                                <span className="m-counts-pending">{awaitingReply} {awaitingReply === 1 ? 'reply' : 'replies'} needed</span>
                              </>
                            ) : null}
                            {item.checkedIn ? (
                              <>
                                <span className="m-dot">·</span>
                                <span>{item.checkedIn} checked in</span>
                              </>
                            ) : null}
                          </>
                        ) : <span>No guests yet</span>}
                      </span>
                      {draft ? <span className="m-card-action">Continue draft</span> : null}
                    </span>
                  </Link>
                  {allowDelete ? (
                    <div className="m-card-tools">
                      <DeleteInvitationButton id={item.id} title={item.title} label="Delete invitation" />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
