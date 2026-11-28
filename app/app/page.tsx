import { Suspense } from 'react';
import Link from 'next/link';
import BrandMark from '@/components/BrandMark';
import Loading from '@/components/Loading';
import DeleteInvitationButton from '@/components/DeleteInvitationButton';
import StartInvitation from '@/components/app/StartInvitation';
import { requireUser } from '@/lib/auth';
import { cachedInvitations, cachedSharedInvitations } from '@/lib/invitation-cache';
import { formatWhen } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export default async function AppHomePage() {
  const user = await requireUser('/app');

  return (
    <main className="m-page">
      <header className="m-head">
        <span className="brand m-brand">
          <BrandMark />
        </span>
        <h1 className="m-title">Your invitations</h1>
        <p className="m-sub">Signed in as {user.email}</p>
      </header>

      <Suspense fallback={<Loading />}>
        <InvitationList userId={user.id} email={user.email} />
      </Suspense>
    </main>
  );
}

async function InvitationList({ userId, email }: { userId: string; email: string }) {
  // Adding a co-host gives them access; this is where they find it. Without the
  // shared half, the invitation only existed for them behind a URL.
  const [owned, shared] = await Promise.all([
    cachedInvitations(userId),
    cachedSharedInvitations(email),
  ]);
  const ownedIds = new Set(owned.map((item) => item.id));
  const saved = [...owned, ...shared.filter((item) => !ownedIds.has(item.id))];
  const now = Date.now();
  // Nearest first, then the archive newest-first — same order as the web home.
  const invitations = [...saved].sort((a, b) => {
    const at = new Date(a.startsAt).getTime() || 0;
    const bt = new Date(b.startsAt).getTime() || 0;
    const aUp = at >= now;
    const bUp = bt >= now;
    if (aUp !== bUp) return aUp ? -1 : 1;
    return aUp ? at - bt : bt - at;
  });

  if (invitations.length === 0) {
    return (
      <div className="m-empty">
        <h2>No invitations yet</h2>
        <p>Start one from a design and it will appear here, ready to send.</p>
        <StartInvitation>Start an invitation</StartInvitation>
      </div>
    );
  }

  return (
    <ul className="m-list">
      {invitations.map((item) => (
        <li key={item.id} className="m-card">
          {/* The card is the list item, not the link, so the delete button can
              sit beside the link instead of inside it (a button in an anchor is
              invalid and unreachable by keyboard). */}
          <Link href={`/app/i/${item.id}`} className="m-card-link">
            <span className="m-card-title">{item.title}</span>
            {ownedIds.has(item.id) ? null : <span className="m-meta">Co-host</span>}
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
          {/* Only the owner may delete, so a shared card offers no such button. */}
          {ownedIds.has(item.id) ? (
            <div className="m-card-tools">
              <DeleteInvitationButton id={item.id} title={item.title} label="Delete invitation" />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
