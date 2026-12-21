'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import styles from './delete.module.css';

export default function DeleteRequest() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/account/delete/request', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }), cache: 'no-store',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.error || 'Could not request deletion. Try again later.');
      setSent(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not request deletion. Try again later.');
    } finally { setBusy(false); }
  }

  return <main className={styles.page}>
    <Link href="/" className={styles.brand} aria-label="Gatherly home">Gatherly</Link>
    <h1>Request account deletion</h1>
    {sent ? <div role="status" className={styles.message}>
      <p>If an account exists for that email, we’ll send a confirmation link. Check your inbox and spam folder.</p>
      <p>Open the link within 30 minutes to confirm deletion. If no email arrives, contact <a href="mailto:hello@withgatherly.com">Gatherly support</a>.</p>
      <button type="button" className={styles.button} onClick={() => { setSent(false); setEmail(''); }}>Request another link</button>
    </div> : <form className={styles.form} onSubmit={submit}>
      <p>Enter your Gatherly account email to request a secure confirmation link. You can also request deletion in the app under Account settings.</p>
      <p>Deleting your account permanently removes your owned invitations and associated photos. Payment receipts may be retained for reconciliation and legal obligations.</p>
      <label className={styles.field} htmlFor="delete-email">Account email
        <input id="delete-email" type="email" autoComplete="email" maxLength={254} required
          value={email} onChange={event => setEmail(event.target.value)} />
      </label>
      <button className={styles.button} disabled={busy}>{busy ? 'Requesting…' : 'Send confirmation link'}</button>
      {error && <p role="alert">{error}</p>}
    </form>}
    <nav className={styles.links} aria-label="Help and privacy"><Link href="/privacy">Privacy policy</Link><Link href="/support">Support</Link></nav>
  </main>;
}
