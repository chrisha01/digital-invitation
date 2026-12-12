'use client';

import { useState, type FormEvent } from 'react';
import type { EventUpdate } from '@/lib/types';

export default function EventUpdates({ invitationId, initial }: { invitationId: string; initial: EventUpdate[] }) {
  const [updates, setUpdates] = useState([...initial].reverse());
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !message.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(invitationId)}/updates`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const body = await response.json().catch(() => null) as { update?: EventUpdate; error?: string } | null;
      if (!response.ok || !body?.update) throw new Error(body?.error ?? 'Could not post the update.');
      setUpdates((current) => [body.update!, ...current].slice(0, 10));
      setMessage('');
      setNotice('Update posted. Guests will see it on the event page.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not post the update.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="event-updates" className="m-panel m-event-updates">
      <div>
        <h2>Event updates</h2>
        <p>Share a short note with everyone who opens the guest page. RSVP momentum appears there automatically as people respond.</p>
      </div>
      <form onSubmit={(event) => void publish(event)}>
        <label className="field">
          <span className="field-label">Post an update</span>
          <textarea className="input" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={500} rows={3} placeholder="A venue update, reminder, or something guests should know…" />
        </label>
        <div className="m-event-update-submit">
          <span className="m-meta">{message.length}/500</span>
          <button className="btn btn-primary" disabled={busy || !message.trim()}>{busy ? 'Posting…' : 'Post update'}</button>
        </div>
      </form>
      {error ? <p className="m-error" role="alert">{error}</p> : null}
      {notice ? <p className="m-meta" role="status">{notice}</p> : null}
      {updates.length ? (
        <ol className="m-event-update-list">
          {updates.map((update) => (
            <li key={update.id}>
              <p>{update.message}</p>
              <time dateTime={update.createdAt}>{new Date(update.createdAt).toLocaleString()}</time>
            </li>
          ))}
        </ol>
      ) : <p className="m-meta">No updates yet.</p>}
    </section>
  );
}
