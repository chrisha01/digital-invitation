'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import CopyFallback from '@/components/CopyFallback';
import { useCopy } from '@/components/useCopy';
import { guestsOnPlan, PLAN_LABELS, type PlanKey } from '@/lib/plan-caps';
import type { Guest, Invitation, RsvpStatus } from '@/lib/types';
import styles from './AppGuestManager.module.css';

const guestRowId = (id: string) => `guest-row-${id}`;

const STATUS_LABEL: Record<RsvpStatus, string> = {
  yes: 'Attending',
  no: 'Declined',
  maybe: 'Maybe',
  invited: 'Invited',
};

async function readGuests(response: Response): Promise<Guest[]> {
  const body = (await response.json().catch(() => null)) as
    | { guests?: Guest[]; error?: string }
    | null;
  if (!response.ok || !body?.guests) {
    throw new Error(body?.error ?? 'That did not save. Please try again.');
  }
  return body.guests;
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
  /** Signatures for each guest's personal link, issued by the server. */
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
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [numbersCopied, setNumbersCopied] = useState(false);
  const { copy: clipboardCopy, outcome: copyOutcome, clear: clearCopy } = useCopy();
  const router = useRouter();

  const counts = useMemo(() => {
    const attending = guests.filter((guest) => guest.status === 'yes').length;
    const checked = guests.filter((guest) => guest.checkedInAt).length;
    return { invited: guests.length, attending, checked };
  }, [guests]);

  // The same ceiling the guest routes enforce, read over what is on screen.
  // Suite's Infinity leaves this false.
  const room = guestsOnPlan(plan);
  const full = guests.length >= room;

  async function addGuest(e: React.FormEvent) {
    e.preventDefault();
    if (adding || full) return;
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
      setName('');
      setEmail('');
      setHousehold('');
      // A new guest's personal link is signed by the server, so refresh to
      // receive its token.
      router.refresh();
    } catch (problem) {
      setAddError(problem instanceof Error ? problem.message : 'Could not add that guest.');
    } finally {
      setAdding(false);
    }
  }

  async function setStatus(guest: Guest, status: RsvpStatus) {
    setBusy(guest.id);
    setError(null);
    try {
      setGuests(
        await readGuests(
          await fetch(`/api/invitations/${initial.id}/guests`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ guestId: guest.id, patch: { status } }),
          }),
        ),
      );
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That did not save.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleCheckIn(guest: Guest) {
    setBusy(guest.id);
    setError(null);
    try {
      setGuests(
        await readGuests(
          await fetch(`/api/invitations/${initial.id}/checkin`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ guestId: guest.id, undo: Boolean(guest.checkedInAt) }),
          }),
        ),
      );
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That did not save.');
    } finally {
      setBusy(null);
    }
  }

  // Only people who left a number and agreed to be texted may be copied out.
  const phoneList = guests.filter((guest) => guest.phone && guest.smsConsent);

  async function copyGuestLink(guest: Guest) {
    const token = guestLinks[guest.id];
    if (!token) return;
    clearCopy();
    const path = `/i/${initial.id}?g=${encodeURIComponent(guest.id)}&t=${token}`;
    const result = await clipboardCopy(origin ? `${origin}${path}` : path);
    if (result?.outcome === 'copied') {
      setCopied(guest.id);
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
      <Link href={`/app/i/${initial.id}`} className="m-back">
        ‹ Invitation
      </Link>

      <header className="m-head">
        <p className="m-eyebrow">{initial.title || initial.event.title}</p>
        <h1 className="m-title">Guests</h1>
        <p className="m-sub">Replies and the door, in one place.</p>
        <div>
          <Link href={`/host/${initial.id}/checkin`} className="btn btn-ghost">
            Scan guest pass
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
                <td>{STATUS_LABEL[guest.status]}</td>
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
            <button className={`btn btn-primary ${styles.submit}`} aria-disabled={adding || full}>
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
        {guests.length && !phoneList.length ? (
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
                  {guest.id === addedGuest?.id ? <span className={styles.badge}>Just added</span> : null}
                </span>
                <span className="m-guest-controls">
                  <select
                    className="m-select"
                    value={guest.status}
                    disabled={busy === guest.id}
                    onChange={(e) => void setStatus(guest, e.target.value as RsvpStatus)}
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
                    disabled={busy === guest.id}
                    onClick={() => void toggleCheckIn(guest)}
                  >
                    {guest.checkedInAt ? 'Checked in ✓' : 'Check in'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    disabled={!guestLinks[guest.id]}
                    aria-label={`Copy ${guest.name}'s personal link`}
                    onClick={() => void copyGuestLink(guest)}
                  >
                    {copied === guest.id ? 'Copied' : 'Copy link'}
                  </button>
                </span>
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
