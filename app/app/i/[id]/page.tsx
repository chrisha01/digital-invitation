import Link from 'next/link';
import { IconLabel } from '@/components/GatherlyIcon';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import DeleteInvitationButton from '@/components/DeleteInvitationButton';
import DesignFonts from '@/components/DesignFonts';
import GuestView from '@/components/GuestView';
import InvitationCard from '@/components/InvitationCard';
import AnonymousDraftOverview from '@/components/app/AnonymousDraftOverview';
import EventPageButtonContent from '@/components/app/EventPageButtonContent';
import MomentsButtonContent from '@/components/app/MomentsButtonContent';
import PlanBadge from '@/components/PlanBadge';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import AppShareLink from '@/components/app/AppShareLink';
import ContextualGuide from '@/components/app/ContextualGuide';
import { canManage, isOwner } from '@/lib/access';
import { readSession, requireUser, SESSION_COOKIE } from '@/lib/auth';
import { hasDraftAccess } from '@/lib/draft-access';
import { guestHeads } from '@/lib/checkin';
import { formatWhen } from '@/lib/dates';
import { eventPagesAllowed, guestsOnPlan, momentsAllowed, paidPlansAbove, seatingAllowed } from '@/lib/plan-caps';
import { guestFacing } from '@/lib/guest-view';
import { isConfirmedAttendee, isAwaitingApproval, isWaitlisted } from '@/lib/rsvp-status';
import { getInvitation, ownerPlan } from '@/lib/store';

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
  const guideHref = invitationHref;
  const guideTrigger = guide === 'after-edit' ? guide : null;
  const previewHref = `${invitationHref}?preview=guest`;
  const guestPreview = preview === 'guest';
  const next = guestPreview ? previewHref : guide === 'after-edit' ? `${invitationHref}?guide=after-edit` : invitationHref;
  const jar = await cookies();
  const [user, inv] = await Promise.all([
    readSession(jar.get(SESSION_COOKIE)?.value),
    getInvitation(id),
  ]);
  const cookieHeader = jar.getAll().map(({ name, value }) => `${name}=${value}`).join('; ');
  const draftAccess = !user && await hasDraftAccess(
    new Request('http://localhost', { headers: { cookie: cookieHeader } }),
    id,
  );
  if (!user && !draftAccess) await requireUser(next);
  if (!inv || (!canManage(inv, user) && !draftAccess)) notFound();
  if (!user && draftAccess) {
    return (
      <>
        <DesignFonts />
        <AnonymousDraftOverview invitation={inv} />
      </>
    );
  }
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
  const attending = guests.filter(isConfirmedAttendee);
  const heads = attending.reduce((sum, guest) => sum + guestHeads(guest), 0);
  const checkedIn = guests.filter((guest) => guest.checkedInAt).length;
  const approvalRequests = guests.filter((guest) => !guest.companionOf && isAwaitingApproval(guest)).length;
  const waitlisted = guests.filter((guest) => !guest.companionOf && isWaitlisted(guest)).length;
  // Anyone who has answered, whichever way they answered: the figure a host
  // actually watches is how much of the list is still silent.
  const replied = guests.filter((guest) => guest.status !== 'invited').length;
  const replyPct = guests.length ? Math.round((replied / guests.length) * 100) : 0;
  const recentReplies = guests
    .filter((guest) => guest.status !== 'invited')
    .sort((a, b) => (Date.parse(b.respondedAt ?? '') || 0) - (Date.parse(a.respondedAt ?? '') || 0))
    .slice(0, 3);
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
    if (isConfirmedAttendee(guest)) entry.attending += 1;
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

      <div className="m-dashboard-top">
        <section className="m-panel m-quick-actions m-dashboard-overview" aria-label="RSVP status and next action">
          <div className="m-overview-status">
            <p className="m-eyebrow">{guests.length ? 'RSVP status' : 'Getting started'}</p>
            <h2>{guests.length === 0 ? 'Build your guest list' : replied === guests.length ? 'All guests have replied' : `${replied} of ${guests.length} guests replied`}</h2>
            <p>{guests.length === 0
              ? 'Add your guests here, or share the invitation link with your group.'
              : replied === guests.length
                ? 'Your RSVP list is up to date.'
                : `${guests.length - replied} ${guests.length - replied === 1 ? 'guest still needs' : 'guests still need'} a reply.`}</p>
            {guests.length ? (
              <>
                <div
                  className="m-replies-meter"
                  role="progressbar"
                  aria-label="Guest replies"
                  aria-valuemin={0}
                  aria-valuemax={guests.length}
                  aria-valuenow={replied}
                >
                  <span style={{ width: `${replyPct}%` }} />
                </div>
                <p className="m-replies-detail">
                  {attending.length} attending · {heads} {heads === 1 ? 'head' : 'heads'}
                  {checkedIn ? ` · ${checkedIn} checked in` : null}
                  {approvalRequests ? ` · ${approvalRequests} awaiting approval` : null}
                  {waitlisted ? ` · ${waitlisted} waitlisted` : null}
                </p>
              </>
            ) : null}
          </div>
          <div className="m-quick-actions-buttons">
            <Link className="btn btn-primary" href={guests.length === 0 ? `${invitationHref}/guests` : replied === guests.length ? `${invitationHref}/guests` : `${invitationHref}/manage`}>
              {guests.length === 0 ? 'Add guests' : replied === guests.length ? 'Review guest list' : 'Nudge guests'}
            </Link>
          </div>
        </section>

        <AppShareLink
          id={inv.id}
          sectionId="share-invitation"
          guestListFull={guestListFull}
          privateEvent={inv.settings.visibility === 'private'}
        />

        <details className="m-panel m-preview-disclosure">
          <summary>
            <span>Preview invitation</span>
            <span className="m-meta">Open preview</span>
          </summary>
          <div className="m-preview">
            <InvitationCard inv={inv} />
          </div>
        </details>
      </div>

      <section className="m-panel m-actions" aria-label="Manage event">
        <div className="m-panel-head">
          <h2>Manage event</h2>
        </div>
        <div className="m-action-grid">
          {/* A document navigation lets browser Back trigger the editor’s unsaved-changes warning. */}
          <a className="btn btn-ghost" href={`/app/i/${inv.id}/edit`}>
            <IconLabel name="edit">Edit invitation</IconLabel>
          </a>
          {guests.length > 0 && replied < guests.length ? (
            <Link className="btn btn-ghost" href={`/app/i/${inv.id}/guests`}>
              <IconLabel name="users">Guests &amp; check-in</IconLabel>
            </Link>
          ) : null}
          <Link className="btn btn-ghost" href={`/app/i/${inv.id}/guest`}>
            <IconLabel name="user">Preview as a guest</IconLabel>
          </Link>
          <Link className="btn btn-ghost" href={`/app/i/${inv.id}/manage`}>
            <IconLabel name="sliders">Guest &amp; co-host tools</IconLabel>
          </Link>
          {/* Seating needs a guest list before it can do anything. */}
          {guests.length ? (
            seats ? (
              <Link className="btn btn-ghost" href={`/app/i/${inv.id}/seating`}>
                <IconLabel name="layers">Seating plan</IconLabel>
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
        </div>
        <div className="m-suite-actions">
          {(eventPagesAllowed(plan) || inv.eventPage || owner) && (
            <div className="m-suite-action">
              {eventPagesAllowed(plan) || inv.eventPage ? (
                <Link className="btn btn-event-page" href={`/app/i/${inv.id}/event-page`}>
                  <EventPageButtonContent
                    title={eventPagesAllowed(plan) ? 'Event Page editor' : 'View saved Event Page'}
                    subtitle={eventPagesAllowed(plan) ? 'Schedules, venue and guest details' : 'Your saved page · read-only'}
                  />
                </Link>
              ) : (
                <PlanUpgrade
                  plans={['letter', 'suite']}
                  reason="eventPages"
                  title="Unlock Event Pages"
                  plan={plan}
                  className="btn btn-event-page"
                  label={<EventPageButtonContent title="Unlock Event Pages" subtitle="Available on Letter and Suite" />}
                />
              )}
            </div>
          )}
          <div className="m-suite-action">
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

      {recentReplies.length || households.size || answerLines.length ? (
        <section className="m-guest-activity" aria-label="Guest activity">
          <h2 className="m-group-title">Guest activity</h2>
          {recentReplies.length ? (
            <section id="guest-replies" className="m-group">
              <div className="m-panel-head">
                <h2 className="m-group-title">Recent replies</h2>
                <Link className="m-meta" href={`/app/i/${inv.id}/guests`}>View all guests</Link>
              </div>
              <ul className="m-guests">
                {recentReplies.map((guest) => {
                  const status = isAwaitingApproval(guest)
                    ? { label: 'Awaiting approval', tone: 'is-maybe' }
                    : isWaitlisted(guest)
                      ? { label: 'Waitlisted', tone: 'is-invited' }
                      : guest.approvalStatus === 'declined'
                        ? { label: 'Request declined', tone: 'is-no' }
                        : STATUS_LABEL[guest.status] ?? STATUS_LABEL.invited;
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
            </section>
          ) : null}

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
        </section>
      ) : null}
    </main>
  );
}
