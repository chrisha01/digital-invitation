'use client';


import { IconLabel } from '@/components/GatherlyIcon';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import CopyFallback from '@/components/CopyFallback';
import ContextualGuide from '@/components/app/ContextualGuide';
import { useCopy } from '@/components/useCopy';
import { eventPagesAllowed, guestsOnPlan, PLAN_LABELS, type PlanKey } from '@/lib/plan-caps';
import type { Guest, Invitation, RsvpStatus } from '@/lib/types';
import { isAwaitingApproval, isBlockedFromCheckIn, isConfirmedAttendee, isWaitlisted } from '@/lib/rsvp-status';
import styles from './AppGuestManager.module.css';
import { ensureContentRules } from '@/lib/client-content-rules';

const guestRowId = (id: string) => `guest-row-${id}`;

const STATUS_LABEL: Record<RsvpStatus, string> = {
  yes: 'Attending',
  no: 'Declined',
  maybe: 'Maybe',
  invited: 'Invited',
};

function guestStatusLabel(guest: Guest): string {
  if (isAwaitingApproval(guest)) return 'Awaiting approval';
  if (isWaitlisted(guest)) return 'Waitlisted';
  if (guest.approvalStatus === 'declined') return 'Request declined';
  return STATUS_LABEL[guest.status];
}

async function readGuestChange(response: Response): Promise<{ guests: Guest[]; removed?: Guest }> {
  const body = (await response.json().catch(() => null)) as
    | { guests?: Guest[]; removed?: Guest; error?: string }
    | null;
  if (!response.ok || !body?.guests) {
    throw new Error(body?.error ?? 'That did not save. Please try again.');
  }
  return { guests: body.guests, removed: body.removed };
}

async function readGuests(response: Response): Promise<Guest[]> {
  return (await readGuestChange(response)).guests;
}

/** Guest list, replies and door check-in, sized for the phone. */
export default function AppGuestManager({
  initial,
  plan,
  guestLinks = {},
  origin = '',
}: {
  initial: Invitation;
  /** The owner's plan; it sets this invitation's guest ceiling. */
  plan: PlanKey;
  /** Short personal-link codes, issued by the server. */
  guestLinks?: Record<string, string>;
  /** Absolute base for the link, so it can be texted as-is. */
  origin?: string;
}) {
  const [guests, setGuests] = useState<Guest[]>(initial.guests);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [household, setHousehold] = useState('');
  const [adding, setAdding] = useState(false);
  const [addedGuest, setAddedGuest] = useState<Guest | null>(null);
  const [firstGuestGuide, setFirstGuestGuide] = useState<string | null>(null);
  const [nativeShareAvailable, setNativeShareAvailable] = useState(false);
  const [shared, setShared] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [openActions, setOpenActions] = useState<string | null>(null);
  const [removedGuest, setRemovedGuest] = useState<Guest | null>(null);
  const [managementNotice, setManagementNotice] = useState('');
  const editName = useRef<HTMLInputElement>(null);
  const writing = adding || busy;
  const guestsUrl = `/api/invitations/${initial.id}/guests`;

  useEffect(() => {
    if (editing) editName.current?.focus();
  }, [editing]);
  useEffect(() => {
    setNativeShareAvailable(typeof navigator.share === 'function');
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [numbersCopied, setNumbersCopied] = useState(false);
  const { copy: clipboardCopy, outcome: copyOutcome, clear: clearCopy } = useCopy();
  const router = useRouter();

  const counts = useMemo(() => {
    const attending = guests.filter(isConfirmedAttendee).length;
    const approval = guests.filter((guest) => !guest.companionOf && isAwaitingApproval(guest)).length;
    const waitlisted = guests.filter((guest) => !guest.companionOf && isWaitlisted(guest)).length;
    const checked = guests.filter((guest) => guest.checkedInAt).length;
    return { invited: guests.length, attending, checked, approval, waitlisted };
  }, [guests]);

  // The same ceiling the guest routes enforce, read over what is on screen.
  // Suite's Infinity leaves this false.
  const room = guestsOnPlan(plan);
  const full = guests.length >= room;

  async function addGuest(e: React.FormEvent) {
    e.preventDefault();
    if (writing || full) return;
    setAdding(true);
    setAddedGuest(null);
    setError(null);
    setAddError(null);
    try {
      const next = await readGuests(
        await fetch(`/api/invitations/${initial.id}/guests`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, email, household }),
        }),
      );
      setGuests(next);
      // The single-guest POST appends this guest in the locked update. Use
      // that response row, not a name match or a diff against stale state.
      setAddedGuest(next.at(-1) ?? null);
      if (initial.guests.length === 0 && next.length === 1) {
        setFirstGuestGuide(next[0]?.id ?? null);
      }
      setName('');
      setEmail('');
      setHousehold('');
      // Refresh so the server can assign a code to the new guest.
      router.refresh();
    } catch (problem) {
      setAddError(problem instanceof Error ? problem.message : 'Could not add that guest.');
    } finally {
      setAdding(false);
    }
  }

  async function changeGuests(work: () => Promise<Response>, onSuccess?: (removed?: Guest) => void) {
    if (writing) return;
    setBusy(true);
    setError(null);
    try {
      const result = await readGuestChange(await work());
      setGuests(result.guests);
      onSuccess?.(result.removed);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That did not save.');
    } finally {
      setBusy(false);
    }
  }

  function patchGuest(guest: Guest, patch: Partial<Guest>, onSuccess?: () => void) {
    return changeGuests(() => fetch(guestsUrl, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ guestId: guest.id, patch }),
    }), onSuccess);
  }

  function saveGuest(e: React.FormEvent<HTMLFormElement>, guest: Guest) {
    e.preventDefault();
    const details = new FormData(e.currentTarget);
    const name = String(details.get('name') ?? '').trim();
    if (!name) {
      setError('A guest needs a name.');
      return;
    }
    return patchGuest(guest, {
      name,
      email: String(details.get('email') ?? '').trim(),
      household: String(details.get('household') ?? '').trim(),
    }, () => {
      setEditing(null);
      setManagementNotice(`Guest updated: ${name}.`);
    });
  }

  function removeGuest(guest: Guest) {
    return changeGuests(() => fetch(`${guestsUrl}?guestId=${encodeURIComponent(guest.id)}`, {
      method: 'DELETE',
    }), (removed) => {
      if (editing === guest.id) setEditing(null);
      if (addedGuest?.id === guest.id) setAddedGuest(null);
      if (removed) {
        setRemovedGuest(removed);
        setManagementNotice(`Guest removed: ${removed.name}.`);
      }
    });
  }

  function undoRemoval(guest: Guest) {
    return changeGuests(() => fetch(guestsUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ restore: guest }),
    }), () => {
      setRemovedGuest(null);
      setManagementNotice(`Guest restored: ${guest.name}.`);
      router.refresh();
    });
  }

  function toggleCheckIn(guest: Guest) {
    return changeGuests(() => fetch(`/api/invitations/${initial.id}/checkin`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ guestId: guest.id, undo: Boolean(guest.checkedInAt) }),
    }));
  }

  // Only people who left a number and agreed to be texted may be copied out.
  const phoneList = guests.filter((guest) => guest.phone && guest.smsConsent);

  async function shareGuestLink(guest: Guest, eventPage = false) {
    const code = guestLinks[guest.id];
    if (!code) return;
    try { if (!await ensureContentRules(initial.id)) return; }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not load content rules.'); return; }
    clearCopy();
    const path = `/g/${encodeURIComponent(code)}${eventPage ? '?page=event' : ''}`;
    const shareKey = eventPage ? `${guest.id}:event` : guest.id;
    const url = origin ? `${origin}${path}` : `${window.location.origin}${path}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: eventPage ? `${guest.name}’s Event Page` : `${guest.name}’s invitation`,
          text: eventPage ? `Personal Event Page link for ${guest.name}.` : `Share this personal invitation link with ${guest.name}.`,
          url,
        });
        setShared(shareKey);
        window.setTimeout(() => setShared(null), 1600);
        return;
      } catch (problem) {
        // A dismissed native share sheet is an intentional user choice. Only
        // fall back to copying when the share action itself failed.
        if (problem instanceof DOMException && problem.name === 'AbortError') return;
      }
    }
    const result = await clipboardCopy(url);
    if (result?.outcome === 'copied') {
      setCopied(shareKey);
      window.setTimeout(() => setCopied(null), 1600);
    }
  }

  async function copyNumbers() {
    if (!phoneList.length) return;
    clearCopy();
    setNumbersCopied(false);
    const result = await clipboardCopy(
      phoneList.map((guest) => `${guest.name}: ${guest.phone}`).join('\n'),
    );
    if (result?.outcome === 'copied') {
      setNumbersCopied(true);
      window.setTimeout(() => setNumbersCopied(false), 1600);
    }
  }

  return (
    <main className="m-page m-guest-page">
      <ContextualGuide
        invitationId={initial.id}
        trigger={firstGuestGuide ? `first-guest-${firstGuestGuide}` : null}
        href={firstGuestGuide ? `#${guestRowId(firstGuestGuide)}` : '#guest-replies'}
        title="Your guest’s RSVP link is ready"
        description="Find their personal link in the guest list and send it directly to them."
        action="View guest"
      />
      <Link href={`/app/i/${initial.id}`} className="m-back">
        ‹ Invitation
      </Link>

      <header className="m-head">
        <p className="m-eyebrow">{initial.title || initial.event.title}</p>
        <h1 className="m-title">Guests</h1>
        <p className="m-sub">Replies and the door, in one place.</p>
        <div>
          <Link href={`/host/${initial.id}/checkin`} className="btn btn-ghost">
            <IconLabel name="scan">Scan guest pass</IconLabel>
          </Link>
        </div>
      </header>

      <div className="m-stats">
        <div className="m-stat">
          <span>{counts.invited}</span>
          <small>Invited</small>
        </div>
        <div className="m-stat">
          <span>{counts.attending}</span>
          <small>Attending</small>
        </div>
        <div className="m-stat">
          <span>{counts.checked}</span>
          <small>Checked in</small>
        </div>
      </div>
      {counts.approval || counts.waitlisted ? (
        <p className="m-meta m-approval-counts">
          {counts.approval ? `${counts.approval} awaiting approval` : null}
          {counts.approval && counts.waitlisted ? ' · ' : null}
          {counts.waitlisted ? `${counts.waitlisted} waitlisted` : null}
        </p>
      ) : null}

      {/* Paper gets the names and replies; the screen keeps the controls. */}
      <section className="m-print-list">
        <h2>{initial.title || initial.event.title}</h2>
        <p>
          Guest list · {guests.length} {guests.length === 1 ? 'guest' : 'guests'}
        </p>
        <table>
          <thead>
            <tr>
              <th>Guest</th>
              <th>Household</th>
              <th>Reply</th>
              <th>At the door</th>
            </tr>
          </thead>
          <tbody>
            {guests.map((guest) => (
              <tr key={guest.id}>
                <td>{guest.name}</td>
                <td>{guest.household || '—'}</td>
                <td>{guestStatusLabel(guest)}</td>
                <td>{guest.checkedInAt ? 'Checked in' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="m-panel">
        <h2>Add a guest</h2>
        {Number.isFinite(room) ? (
          <p>
            {full
              ? `${guests.length} of ${room} guests · this is the ${PLAN_LABELS[plan]} plan's limit. ` +
                'Remove a guest or choose a larger plan to add more.'
              : `${guests.length} of ${room} guests · the ${PLAN_LABELS[plan]} plan's limit on this invitation.`}
          </p>
        ) : null}
        <form onSubmit={(e) => void addGuest(e)} className={`m-form ${styles.form}`}>
          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={full}
              required
            />
          </label>
          <label className="field">
            <span className="field-label">
              Email <span className="muted">(optional)</span>
            </span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              disabled={full}
            />
          </label>
          <label className="field">
            <span className="field-label">
              Household <span className="muted">(optional)</span>
            </span>
            <input
              className="input"
              value={household}
              onChange={(e) => setHousehold(e.target.value)}
              disabled={full}
            />
          </label>
          <div className={styles.actions}>
            <button className={`btn btn-primary ${styles.submit}`} aria-disabled={writing || full}>
              {full ? 'Guest limit reached' : adding ? 'Adding…' : 'Add guest'}
            </button>
            <div className={styles.feedback} data-confirmed={addedGuest ? '' : undefined}>
              <p className={styles.message} role="status" aria-atomic="true">
                {addedGuest ? <>Guest added: {addedGuest.name}.</> : null}
              </p>
              <p className={styles.addError} role="alert">{addError}</p>
              {addedGuest && guests.some((guest) => guest.id === addedGuest.id) ? (
                <a className={styles.viewGuest} href={`#${guestRowId(addedGuest.id)}`}>
                  View guest
                </a>
              ) : null}
            </div>
          </div>
        </form>
      </section>

      {error ? <p className="m-error" role="alert">{error}</p> : null}

      <section className="m-group">
        <div className="m-panel-head">
          <h2 className="m-group-title">Guest list · {guests.length}</h2>
          <span className="m-head-tools">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              disabled={!guests.length}
              onClick={() => window.print()}
            >
              Print list
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              disabled={!phoneList.length}
              onClick={() => void copyNumbers()}
            >
              {numbersCopied ? 'Copied' : 'Copy numbers'}
            </button>
          </span>
        </div>
        <div className={styles.managementFeedback}>
          <p role="status" aria-atomic="true">{managementNotice}</p>
          {removedGuest ? (
            <button type="button" className="btn btn-ghost btn-small" disabled={writing} onClick={() => void undoRemoval(removedGuest)}>
              Undo removal
            </button>
          ) : null}
        </div>
        {guests.length > 0 && !phoneList.length ? (
          <p className="m-meta">
            No guest has left a number they agreed to be texted on, so there is nothing to copy
            yet.
          </p>
        ) : null}
        {guests.length === 0 ? (
          <div className="m-empty">
            <h2>No guests yet</h2>
            <p>Add the first name above and the list starts here.</p>
          </div>
        ) : (
          <ul className="m-guests">
            {guests.map((guest) => (
              <li
                key={guest.id}
                id={guestRowId(guest.id)}
                tabIndex={-1}
                className={`m-guest-row ${guest.id === addedGuest?.id ? styles.recentRow : ''}`}
              >
                <span className="m-guest-name">
                  {guest.name}
                  {guest.household ? <small>{guest.household}</small> : null}
                  {isAwaitingApproval(guest) ? <small className="m-approval-state">Awaiting approval</small> : null}
                  {isWaitlisted(guest) ? <small className="m-waitlist-state">Waitlisted</small> : null}
                  {guest.approvalStatus === 'declined' ? <small className="m-approval-state">Request declined</small> : null}
                  {guest.id === addedGuest?.id ? <span className={styles.badge}>Just added</span> : null}
                </span>
                <div className="m-guest-controls" onKeyDown={(event) => {
                  if (event.key === 'Escape' && openActions === guest.id) {
                    setOpenActions(null);
                    event.currentTarget.querySelector<HTMLButtonElement>('[data-more-trigger]')?.focus();
                  }
                }}>
                  {!guest.companionOf && isAwaitingApproval(guest) ? (
                    <>
                      <button type="button" className="btn btn-primary btn-small" disabled={writing} onClick={() => void patchGuest(guest, { approvalStatus: 'approved' })}>Approve</button>
                    </>
                  ) : null}
                  {!guest.companionOf && isWaitlisted(guest) ? (
                    <button type="button" className="btn btn-primary btn-small" disabled={writing} onClick={() => void patchGuest(guest, { approvalStatus: 'approved' })}>Approve place</button>
                  ) : null}
                  <select
                    className="m-select"
                    value={guest.status}
                    disabled={writing}
                    onChange={(e) => void patchGuest(guest, { status: e.target.value as RsvpStatus })}
                    aria-label={`Reply from ${guest.name}`}
                  >
                    {(['invited', 'yes', 'maybe', 'no'] as const).map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABEL[status]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={`btn btn-small ${guest.checkedInAt ? 'btn-ghost' : 'btn-primary'}`}
                    disabled={writing || isBlockedFromCheckIn(guest)}
                    title={isBlockedFromCheckIn(guest) ? 'Only approved guests can check in' : undefined}
                    onClick={() => void toggleCheckIn(guest)}
                  >
                    <IconLabel name="check">{guest.checkedInAt ? 'Checked in' : 'Check in'}</IconLabel>
                  </button>
                  <button
                    type="button"
                    data-more-trigger
                    className={`btn btn-ghost btn-small ${styles.moreSummary}`}
                    aria-label={`More actions for ${guest.name}`}
                    aria-expanded={openActions === guest.id}
                    aria-controls={`guest-actions-${guest.id}`}
                    onClick={() => setOpenActions(openActions === guest.id ? null : guest.id)}
                  >
                    More
                  </button>
                  <div id={`guest-actions-${guest.id}`} hidden={openActions !== guest.id} className={styles.moreActionsPanel}>
                      {!guest.companionOf && isAwaitingApproval(guest) ? (
                        <>
                          {initial.settings.waitlistEnabled === true ? <button type="button" className="btn btn-ghost btn-small" disabled={writing} onClick={() => void patchGuest(guest, { approvalStatus: 'waitlisted' })}>Waitlist</button> : null}
                          <button type="button" className="btn btn-ghost btn-small" disabled={writing} onClick={() => void patchGuest(guest, { approvalStatus: 'declined' })}>Decline</button>
                        </>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        disabled={!guestLinks[guest.id]}
                        aria-label={`${nativeShareAvailable ? 'Share' : 'Copy'} ${guest.name}'s personal link`}
                        onClick={() => void shareGuestLink(guest)}
                      >
                        <IconLabel name={shared === guest.id || copied === guest.id ? 'check' : nativeShareAvailable ? 'share' : 'link'}>{shared === guest.id ? 'Shared' : copied === guest.id ? 'Copied' : nativeShareAvailable ? 'Share' : 'Copy link'}</IconLabel>
                      </button>
                      {eventPagesAllowed(plan) && initial.eventPage?.published && <button
                        type="button" className="btn btn-ghost btn-small" disabled={!guestLinks[guest.id]}
                        aria-label={`${nativeShareAvailable ? 'Share' : 'Copy'} ${guest.name}'s personal Event Page link`}
                        onClick={() => void shareGuestLink(guest, true)}>
                        <IconLabel name={shared === `${guest.id}:event` || copied === `${guest.id}:event` ? 'check' : 'share'}>
                          {shared === `${guest.id}:event` ? 'Shared' : copied === `${guest.id}:event` ? 'Copied' : 'Event Page link'}
                        </IconLabel>
                      </button>}
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        disabled={writing}
                        aria-label={`Edit ${guest.name}`}
                        aria-expanded={editing === guest.id}
                        onClick={() => { setError(null); setEditing(editing === guest.id ? null : guest.id); }}
                      >
                        <IconLabel name="edit">Edit</IconLabel>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        disabled={writing}
                        aria-label={`Remove ${guest.name}`}
                        onClick={() => void removeGuest(guest)}
                      >
                        <IconLabel name="trash">Remove</IconLabel>
                      </button>
                  </div>
                </div>
                {editing === guest.id ? (
                  <form className={`m-form ${styles.editForm}`} aria-label={`Edit ${guest.name}`} onSubmit={(e) => void saveGuest(e, guest)}>
                    <label className="field">
                      <span className="field-label">Name</span>
                      <input ref={editName} className="input" name="name" defaultValue={guest.name} maxLength={120} required />
                    </label>
                    <label className="field">
                      <span className="field-label">Email <span className="muted">(optional)</span></span>
                      <input className="input" name="email" type="email" defaultValue={guest.email} maxLength={200} />
                    </label>
                    <label className="field">
                      <span className="field-label">Household <span className="muted">(optional)</span></span>
                      <input className="input" name="household" defaultValue={guest.household ?? ''} maxLength={80} />
                    </label>
                    <div className={styles.actions}>
                      <button className="btn btn-primary btn-small" disabled={writing}>Save guest</button>
                      <button type="button" className="btn btn-ghost btn-small" disabled={writing} onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <p className="sr-only" role="status">
          {numbersCopied ? 'Phone numbers copied' : ''}
        </p>
      </section>

      {copyOutcome && copyOutcome.outcome === 'failed' ? (
        <CopyFallback outcome={copyOutcome} />
      ) : null}

      <p className="m-note">
        A personal link opens the invitation with this guest&rsquo;s name on the reply form and
        their entry pass.
      </p>
    </main>
  );
}
