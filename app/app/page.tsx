import { Suspense } from 'react';
import Link from 'next/link';
import BrandMark from '@/components/BrandMark';
import Loading from '@/components/Loading';
import DeleteInvitationButton from '@/components/DeleteInvitationButton';
import RefreshDraftList from '@/components/app/RefreshDraftList';
import { requireUser } from '@/lib/auth';
import { cachedMyInvitations } from '@/lib/my-invitations';
import { formatWhen } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export default async function AppHomePage() {
  const user = await requireUser('/app');

  return (
    <main className="m-page m-page-invitations">
      <header className="m-head">
        <Link href="/" className="brand m-brand" aria-label="Gatherly home">
          <BrandMark />
        </Link>
        <h1 className="m-title">Your invitations</h1>
        <p className="m-sub">Signed in as {user.email}</p>
      </header>

      <Suspense fallback={<Loading />}>
        <InvitationList userId={user.id} />
      </Suspense>
    </main>
  );
}

async function InvitationList({ userId }: { userId: string }) {
  const saved = await cachedMyInvitations(userId);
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
          {/* Give the create flow its own history document. A fast second Back
              should not depend on the restored create page's router hydration. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="btn btn-primary" href="/app/create">Create your first invitation</a>
        </div>
      ) : null}
      {owned.length > 0 && (
        <section className="m-panel">
          <h2>Your invitations</h2>
          <ul className="m-list">
            {owned.map((item) => (
              <li key={item.id} className="m-card">
                <Link href={`/app/i/${item.id}`} className="m-card-link">
                  <span className="m-card-title">{item.title}</span>
                  <span className="m-card-when">{formatWhen(item.startsAt)}</span>
                  {item.location ? <span className="m-card-where">{item.location}</span> : null}
                  <span className="m-counts">
                    <span>{item.guestCount} guests</span>
                    <span className="m-dot">·</span>
                    <span>{item.yesCount} attending</span>
                    {item.checkedIn ? (
                      <>
                        <span className="m-dot">·</span>
                        <span>{item.checkedIn} checked in</span>
                      </>
                    ) : null}
                  </span>
                </Link>
                <div className="m-card-tools">
                  <DeleteInvitationButton id={item.id} title={item.title} label="Delete invitation" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {coHosted.length > 0 && (
        <section className="m-panel">
          <h2>Co‑hosted invitations</h2>
          <ul className="m-list">
            {coHosted.map((item) => (
              <li key={item.id} className="m-card">
                <Link href={`/app/i/${item.id}`} className="m-card-link">
                  <span className="m-card-title">{item.title}</span>
                  <span className="m-meta">Co-host</span>
                  <span className="m-card-when">{formatWhen(item.startsAt)}</span>
                  {item.location ? <span className="m-card-where">{item.location}</span> : null}
                  <span className="m-counts">
                    <span>{item.guestCount} guests</span>
                    <span className="m-dot">·</span>
                    <span>{item.yesCount} attending</span>
                    {item.checkedIn ? (
                      <>
                        <span className="m-dot">·</span>
                        <span>{item.checkedIn} checked in</span>
                      </>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}