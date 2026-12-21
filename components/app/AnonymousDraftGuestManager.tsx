'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import CopyFallback from '@/components/CopyFallback';
import { useCopy } from '@/components/useCopy';
import { guestsOnPlan } from '@/lib/plan-caps';
import type { Guest, Invitation } from '@/lib/types';
import { ensureContentRules } from '@/lib/client-content-rules';

async function readGuests(response: Response): Promise<Guest[]> {
  const body = await response.json().catch(() => null) as { guests?: Guest[]; error?: string } | null;
  if (!response.ok || !body?.guests) throw new Error(body?.error ?? 'Could not save the guest list.');
  return body.guests;
}

export default function AnonymousDraftGuestManager({
  invitation,
  guestLinks,
}: {
  invitation: Invitation;
  guestLinks: Record<string, string>;
}) {
  const router = useRouter();
  const [guests, setGuests] = useState(invitation.guests);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [household, setHousehold] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const [nativeShareAvailable, setNativeShareAvailable] = useState(false);
  const { copy, outcome, clear } = useCopy();
  const maxGuests = guestsOnPlan('note');

  useEffect(() => {
    setNativeShareAvailable(typeof navigator.share === 'function');
  }, []);

  async function addGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !name.trim() || guests.length >= maxGuests) return;
    setBusy(true);
    setError('');
    try {
      setGuests(await readGuests(await fetch(`/api/invitations/${encodeURIComponent(invitation.id)}/guests`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, household }),
      })));
      setName('');
      setEmail('');
      setHousehold('');
      router.refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not add that guest.');
    } finally {
      setBusy(false);
    }
  }

  async function updateGuest(event: FormEvent<HTMLFormElement>, guest: Guest) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const nextName = String(fields.get('name') ?? '').trim();
    if (!nextName) {
      setError('A guest needs a name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setGuests(await readGuests(await fetch(`/api/invitations/${encodeURIComponent(invitation.id)}/guests`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          guestId: guest.id,
          patch: {
            name: nextName,
            email: String(fields.get('email') ?? '').trim(),
            household: String(fields.get('household') ?? '').trim(),
          },
        }),
      })));
      setEditingId(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not update that guest.');
    } finally {
      setBusy(false);
    }
  }

  async function removeGuest(guest: Guest) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setGuests(await readGuests(await fetch(
        `/api/invitations/${encodeURIComponent(invitation.id)}/guests?guestId=${encodeURIComponent(guest.id)}`,
        { method: 'DELETE' },
      )));
      if (editingId === guest.id) setEditingId(null);
      router.refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not remove that guest.');
    } finally {
      setBusy(false);
    }
  }

  async function shareGuestLink(guest: Guest) {
    const code = guestLinks[guest.id];
    if (!code) return;
    try { if (!await ensureContentRules(invitation.id)) return; }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not load content rules.'); return; }
    clear();
    const url = `${window.location.origin}/g/${encodeURIComponent(code)}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${guest.name}’s invitation`,
          text: `Share this personal invitation link with ${guest.name}.`,
          url,
        });
        setShared(guest.id);
        window.setTimeout(() => setShared(null), 1600);
        return;
      } catch (problem) {
        if (problem instanceof DOMException && problem.name === 'AbortError') return;
      }
    }
    const result = await copy(url);
    if (result?.outcome === 'copied') {
      setCopied(guest.id);
      window.setTimeout(() => setCopied(null), 1600);
    }
  }

  return (
    <main className="m-page">
      <header className="m-head">
        <Link href={`/app/i/${encodeURIComponent(invitation.id)}`} className="m-back">‹ Back to draft</Link>
        <p className="m-eyebrow">Draft guest list</p>
        <h1 className="m-title">Manage guests</h1>
      </header>
      <section className="m-panel anonymous-guest-manager" aria-labelledby="draft-guests-title">
      <p className="m-eyebrow">Guest list</p>
      <h2 id="draft-guests-title">{guests.length}/{maxGuests} guests</h2>
      <p>Add up to 20 guests to this draft and share a personal link with each one. Email and text sending require an account.</p>

      <form className="m-form anonymous-guest-form" onSubmit={(event) => void addGuest(event)}>
        <label className="field">
          <span className="field-label">Name</span>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required disabled={busy || guests.length >= maxGuests} />
        </label>
        <label className="field">
          <span className="field-label">Email <span className="muted">(optional)</span></span>
          <input className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={200} disabled={busy || guests.length >= maxGuests} />
        </label>
        <label className="field">
          <span className="field-label">Household <span className="muted">(optional)</span></span>
          <input className="input" value={household} onChange={(event) => setHousehold(event.target.value)} maxLength={80} disabled={busy || guests.length >= maxGuests} />
        </label>
        <button className="btn btn-primary" disabled={busy || guests.length >= maxGuests}>
          {busy ? 'Saving…' : guests.length >= maxGuests ? 'Guest limit reached' : 'Add guest'}
        </button>
      </form>

      {error ? <p className="m-error" role="alert">{error}</p> : null}
      {guests.length ? (
        <ul className="anonymous-guest-list">
          {guests.map((guest) => (
            <li key={guest.id}>
              {editingId === guest.id ? (
                <form className="anonymous-guest-edit" onSubmit={(event) => void updateGuest(event, guest)}>
                  <label className="field"><span className="field-label">Name</span><input className="input" name="name" defaultValue={guest.name} maxLength={120} required /></label>
                  <label className="field"><span className="field-label">Email</span><input className="input" name="email" type="email" defaultValue={guest.email} maxLength={200} /></label>
                  <label className="field"><span className="field-label">Household</span><input className="input" name="household" defaultValue={guest.household ?? ''} maxLength={80} /></label>
                  <div className="anonymous-guest-actions">
                    <button className="btn btn-primary btn-small" disabled={busy}>Save guest</button>
                    <button type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <>
                  <span className="anonymous-guest-name">
                    <strong>{guest.name}</strong>
                    {guest.household ? <small>{guest.household}</small> : null}
                  </span>
                  <div className="anonymous-guest-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-small"
                      disabled={busy || !guestLinks[guest.id]}
                      onClick={() => void shareGuestLink(guest)}
                    >
                      {shared === guest.id ? 'Shared' : copied === guest.id ? 'Copied' : nativeShareAvailable ? 'Share personal link' : 'Copy personal link'}
                    </button>
                    <button type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={() => setEditingId(guest.id)}>Edit</button>
                    <button type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={() => void removeGuest(guest)}>Remove</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="m-empty anonymous-guest-empty">
          <h3>No guests yet</h3>
          <p>Add a guest above to create their personal invitation link.</p>
        </div>
      )}
      {outcome?.outcome === 'failed' ? <CopyFallback outcome={outcome} /> : null}
      </section>
    </main>
  );
}
