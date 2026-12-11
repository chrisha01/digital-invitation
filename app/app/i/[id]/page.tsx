import Link from 'next/link';
import { notFound } from 'next/navigation';
import DeleteInvitationButton from '@/components/DeleteInvitationButton';
import DesignFonts from '@/components/DesignFonts';
import GuestView from '@/components/GuestView';
import InvitationCard from '@/components/InvitationCard';
import MomentsButtonContent from '@/components/app/MomentsButtonContent';
import PlanBadge from '@/components/PlanBadge';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import AppShareLink from '@/components/app/AppShareLink';
import ContextualGuide, { GuidePreference } from '@/components/app/ContextualGuide';
import { canManage, isOwner } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { guestHeads } from '@/lib/checkin';
import { formatWhen } from '@/lib/dates';
import { guestsOnPlan, momentsAllowed, paidPlansAbove, seatingAllowed } from '@/lib/plan-caps';
import { guestFacing } from '@/lib/guest-view';
import { getInvitation, ownerPlan } from '@/lib/store';
import styles from './overview.module.css';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  yes: { label: 'Attending', tone: 'is-yes' },
  no: { label: 'Declined', tone: 'is-no' },
  maybe: { label: 'Maybe', tone: 'is-maybe' },
  invited: { label: 'Invited', tone: 'is-invited' },
};

export default async function AppInvitationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ guide?: string; preview?: string }>;
}) {
  const [{ id }, { guide, preview }] = await Promise.all([params, searchParams]);
  const invitationHref = `/app/i/${id}`;
  const guideOpen = guide === 'open';
  const guideTrigger = guide === 'after-edit' ? guide : null;
  const guideHref = `${invitationHref}?guide=open`;
  const previewHref = `${guideHref}&preview=guest`;
  const guestPreview = preview === 'guest';
  const next = guestPreview ? previewHref : guideOpen ? guideHref : invitationHref;
  const [user, inv] = await Promise.all([
    requireUser(next),
    getInvitation(id),
  ]);
  if (!inv || !canManage(inv, user)) notFound();
  if (guestPreview) {
    return (
      <div className="m-guest">
        <DesignFonts />
        <Link href={guideHref} className="m-guest-back">‹ Invitation overview</Link>
        <GuestView
          inv={guestFacing(inv, null)}
          readOnly
          viewer={{ guest: null, name: null, token: null, passSvg: null, linkExpired: false }}
        />
      </div>
    );
  }

  // Co-hosts can edit, but only the owner may delete the invitation itself.
  const owner = isOwner(inv, user);
  // The owner's plan decides whether there is a seating plan to open.
  const plan = await ownerPlan(inv.ownerId);
  const seats = seatingAllowed(plan);

  const guests = inv.guests ?? [];
  const guestListFull = guests.length >= guestsOnPlan(plan);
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

      <ContextualGuide
        invitationId={inv.id}
        trigger={guideTrigger}
        href={previewHref}
        title="Your card is ready to review"
        description="Preview it as a guest to check the details and RSVP flow before sharing."
        action="Preview as a guest"
      />

      <details className={`m-panel ${styles.guide}`} open={guideOpen}>
        <summary className={styles.summary}>What’s next?</summary>
        <ol className={styles.steps}>
          <li>
            <strong>Check what guests will see</strong>
            <p>Open the envelope and review the card without sending a reply.</p>
            <Link className="btn btn-primary" href={previewHref}>Preview as a guest</Link>
          </li>
          <li>
            <strong>Share the invitation</strong>
            {guestListFull ? (
              <p><Link href={`${invitationHref}/guests`}>Send personal links</Link> to guests on your list. The guest list is full, so new replies through the public link can’t be added.</p>
            ) : guests.length ? (
              <p><Link href={`${invitationHref}/guests`}>Send personal links</Link> to guests already on your list. Use the <a href="#share-invitation">public link</a> for people you haven’t added.</p>
            ) : (
              <p><a href="#share-invitation">Copy the public link</a> for an open guest list, or <Link href={`${invitationHref}/guests`}>add guests</Link> and share their personal links instead.</p>
            )}
          </li>
          <li>
            <strong>Track replies</strong>
            <p>Come back here to <a href="#guest-replies">see who’s replied</a>.</p>
          </li>
        </ol>
        <GuidePreference />
      </details>

      <div className="m-preview">
        <InvitationCard inv={inv} />
      </div>

      <AppShareLink id={inv.id} sectionId="share-invitation" guestListFull={guestListFull} />

      {guests.length === 0 ? (
        <p className="m-note">
          No guests yet. Share the public link above or add guests for personal links. Replies
          collect here as they arrive.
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
        <div className="m-moments-action">
          {momentsAllowed(plan) ? (
            <a className="btn btn-moments" href={`/api/invitations/${encodeURIComponent(inv.id)}/camera`}>
              <MomentsButtonContent title="Open Gatherly Moments" subtitle="Your event’s shared camera" />
            </a>
          ) : owner ? (
            <PlanUpgrade
              plans={['suite']}
              reason="moments"
              plan={plan}
              className="btn btn-moments"
              label={<MomentsButtonContent title="Unlock Gatherly Moments" subtitle="A Suite plan feature" />}
            />
          ) : (
            <p className="m-meta">Gatherly Moments is included with Suite. Ask the invitation owner about upgrading.</p>
          )}
        </div>
        <div className="m-action-grid">
          {/* A document navigation lets browser Back trigger the editor’s unsaved-changes warning. */}
          <a className="btn btn-ghost" href={`/app/i/${inv.id}/edit`}>
            Edit the card
          </a>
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
          <Link className="btn btn-ghost" href={`/app/i/${inv.id}/manage#co-hosts`}>
            Co-hosts &amp; access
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

      <section id="guest-replies" className="m-group">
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
