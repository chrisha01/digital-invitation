import Link from 'next/link';
import { notFound } from 'next/navigation';
import DeleteInvitationButton from '@/components/DeleteInvitationButton';
import DesignFonts from '@/components/DesignFonts';
import InvitationCard from '@/components/InvitationCard';
import PlanBadge from '@/components/PlanBadge';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import AppShareLink from '@/components/app/AppShareLink';
import { canManage, isOwner } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { guestHeads } from '@/lib/checkin';
import { formatWhen } from '@/lib/dates';
import { paidPlansAbove, seatingAllowed } from '@/lib/plan-caps';
import { getInvitation, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  yes: { label: 'Attending', tone: 'is-yes' },
  no: { label: 'Declined', tone: 'is-no' },
  maybe: { label: 'Maybe', tone: 'is-maybe' },
  invited: { label: 'Invited', tone: 'is-invited' },
};

export default async function AppInvitationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, inv] = await Promise.all([
    requireUser(`/app/i/${id}`),
    getInvitation(id),
  ]);
  if (!inv || !canManage(inv, user)) notFound();
  // Co-hosts can edit, but only the owner may delete the invitation itself.
  const owner = isOwner(inv, user);
  // The owner's plan decides whether there is a seating plan to open.
  const plan = await ownerPlan(inv.ownerId);
  const seats = seatingAllowed(plan);

  const guests = inv.guests ?? [];
  const attending = guests.filter((guest) => guest.status === 'yes');
  const heads = attending.reduce((sum, guest) => sum + guestHeads(guest), 0);
  const checkedIn = guests.filter((guest) => guest.checkedInAt).length;
  // Anyone who has answered, whichever way they answered: the figure a host
  // actually watches is how much of the list is still silent.
  const replied = guests.filter((guest) => guest.status !== 'invited').length;
  const replyPct = guests.length ? Math.round((replied / guests.length) * 100) : 0;
  // Who belongs together, counted the way the host board counts them: a guest
  // without a household falls back to their group, then to Unassigned.
  const households = new Map<
    string,
    { invited: number; attending: number; checkedIn: number; names: string[] }
  >();
  for (const guest of guests) {
    const key = guest.household?.trim() || guest.tag?.trim() || 'Unassigned';
    const entry = households.get(key) ?? { invited: 0, attending: 0, checkedIn: 0, names: [] };
    entry.invited += 1;
    if (guest.status === 'yes') entry.attending += 1;
    if (guest.checkedInAt) entry.checkedIn += 1;
    entry.names.push(guest.name);
    households.set(key, entry);
  }
  // Answers to the card's questions and the note left with a reply: what the
  // dashboard shows under "Notes from guests", in the app's shape.
  const answerLines = guests
    .filter((guest) => Object.values(guest.answers ?? {}).some(Boolean) || guest.message)
    .map((guest) => ({
      guest,
      entries: Object.entries(guest.answers ?? {}).filter(([, value]) => Boolean(value)),
    }));

  return (
    <main className="m-page">
      <DesignFonts />
      <Link href="/app" className="m-back">
        ‹ Invitations
      </Link>

      <header className="m-head">
        <p className="m-eyebrow">{formatWhen(inv.event.startsAt)}</p>
        <h1 className="m-title">{inv.title || inv.event.title}</h1>
        <p className="m-sub">{[inv.event.location, inv.event.host].filter(Boolean).join(' · ')}</p>
      </header>

      <div className="m-preview">
        <InvitationCard inv={inv} />
      </div>

      <AppShareLink id={inv.id} />

      {guests.length === 0 ? (
        <p className="m-note">
          No guests yet. Add the first names, then send the link above — replies collect here as
          they arrive.
        </p>
      ) : null}

      {/* One figure with its supporting detail, and only once there is a list to
          report on; three boxes of zero said nothing. */}
      {guests.length ? (
        <section className="m-replies" aria-label="Replies">
          <p className="m-replies-count">
            <strong>{replied}</strong> of {guests.length} replied
          </p>
          {/* The sentence states the proportion; the bar only draws it. */}
          <div className="m-replies-meter" aria-hidden="true">
            <span style={{ width: `${replyPct}%` }} />
          </div>
          <p className="m-replies-detail">
            {attending.length} attending · {heads} {heads === 1 ? 'head' : 'heads'}
            {checkedIn ? ` · ${checkedIn} checked in` : null}
          </p>
        </section>
      ) : null}

      <section className="m-panel m-actions" aria-label="Invitation">
        {/* The list is what everything else hangs off, so it leads; the card and
            the two views sit under it instead of queueing as equal pills. */}
        <Link className="btn btn-primary" href={`/app/i/${inv.id}/guests`}>
          Guests &amp; check-in
        </Link>
        <div className="m-action-grid">
          <Link className="btn btn-ghost" href={`/app/i/${inv.id}/edit`}>
            Edit the card
          </Link>
          {/* Seating and reminders need a guest list before they can do anything. */}
          {guests.length ? (
            seats ? (
              <Link className="btn btn-ghost" href={`/app/i/${inv.id}/seating`}>
                Seating plan
              </Link>
            ) : (
              <PlanUpgrade
                plans={paidPlansAbove(plan)}
                reason="seating"
                plan={plan}
                className="btn btn-ghost"
                label={
                  <>
                    Seating plan <PlanBadge />
                  </>
                }
              />
            )
          ) : null}
          <Link className="btn btn-ghost" href={`/app/i/${inv.id}/guest`}>
            Guest page
          </Link>
          {guests.length ? (
            <Link className="btn btn-ghost" href={`/app/i/${inv.id}/manage`}>
              Reminders &amp; messages
            </Link>
          ) : null}
        </div>
        {owner ? (
          <div className="m-danger-zone">
            <DeleteInvitationButton
              id={inv.id}
              title={inv.title || inv.event.title}
              redirectTo="/app"
              label="Delete invitation"
            />
          </div>
        ) : null}
      </section>

      <section className="m-group">
        <h2 className="m-group-title">Guest list · {guests.length}</h2>
        {guests.length === 0 ? (
          <div className="m-empty">
            <h2>No guests yet</h2>
            <p>
              Add people from <Link href={`/app/i/${inv.id}/guests`}>Guests &amp; check-in</Link> and
              their replies land here.
            </p>
          </div>
        ) : (
          <ul className="m-guests">
            {guests.map((guest) => {
              const status = STATUS_LABEL[guest.status] ?? STATUS_LABEL.invited;
              return (
                <li key={guest.id}>
                  <span className="m-guest-name">
                    {guest.name}
                    {guest.household ? <small>{guest.household}</small> : null}
                  </span>
                  <span className={`m-pill ${status.tone}`}>{status.label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {households.size ? (
        <section className="m-panel">
          <div className="m-panel-head">
            <h2>Households &amp; groups</h2>
            <span className="m-meta">
              {households.size} {households.size === 1 ? 'group' : 'groups'}
            </span>
          </div>
          <p>
            A household is the party one envelope is addressed to, so families stay together in
            the list and the seating plan.
          </p>
          <div className="m-rows">
            {[...households.entries()]
              .sort((a, b) => a[0].localeCompare(b[0]))
              .map(([name, entry]) => (
                <div className="m-row" key={name}>
                  <div className="m-row-main">
                    <strong>{name}</strong>
                    <small>
                      {entry.invited} invited · {entry.attending} attending · {entry.checkedIn}{' '}
                      here
                    </small>
                    <small>{entry.names.join(' · ')}</small>
                  </div>
                </div>
              ))}
          </div>
        </section>
      ) : null}

      {answerLines.length ? (
        <section className="m-panel">
          <h2>Notes from guests</h2>
          <div className="m-rows">
            {answerLines.map(({ guest, entries }) => (
              <div className="m-row" key={guest.id}>
                <div className="m-row-main">
                  <strong>{guest.name}</strong>
                  {entries.map(([questionId, value]) => (
                    <small key={questionId}>
                      {inv.settings.questions.find((question) => question.id === questionId)
                        ?.label ?? 'Answer'}
                      : {value}
                    </small>
                  ))}
                  {guest.message ? <small>“{guest.message}”</small> : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
