'use client';

import { useState, type FormEvent } from 'react';
import styles from './EventPageRequests.module.css';

/** Public visitors can ask for an invitation without receiving access immediately. */
export default function EventPageRequestForm({ id }: { id: string }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/event-pages/${encodeURIComponent(id)}/requests`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? 'Could not send your request.');
      setSent(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not send your request.'); }
    finally { setBusy(false); }
  }

  return <section className={styles.panel} aria-label="Request an invitation">
    <h2>Request an invitation</h2>
    {sent ? <p role="status">Your request was submitted for the host to review. If approved, the host can share your personal invitation.</p> : <>
      <p>Send your name and email to the host for approval.</p>
      <form className={styles.form} onSubmit={event => void submit(event)}>
        <label>Your name<input autoComplete="name" required maxLength={120} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Email address<input autoComplete="email" type="email" required maxLength={200} value={email} onChange={e => setEmail(e.target.value)} /></label>
        <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </>}
  </section>;
}
