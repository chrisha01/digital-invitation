'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import DeleteRequest from './request';
import styles from './delete.module.css';

export default function DeleteConfirmation() {
  const [token, setToken] = useState<string | null>(null);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (value) setToken(value);
    else setToken(previous => previous ?? '');
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || confirm !== 'DELETE' || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/account/delete/confirm', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, confirm }), cache: 'no-store',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.error || 'Could not delete the account.');
      setToken('');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the account.');
    } finally { setBusy(false); }
  }

  if (!token && !done) return <DeleteRequest />;

  return <main className={styles.page}>
    <h1>{done ? 'Account deleted' : 'Confirm account deletion'}</h1>
    {done ? <div className={styles.message} role="status"><p>Your account has been permanently deleted.</p><Link href="/">Return to Gatherly</Link></div> :
      !token ? <p>This link is invalid or has already been used. Open the link from your latest deletion email.</p> :
        <form className={styles.form} onSubmit={submit}>
          <p>This permanently deletes your account, invitations you own and their photos. Payment receipts may be retained.</p>
          <label className={styles.field}>Type DELETE to confirm<input value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="off" /></label>
          <button className={`${styles.button} ${styles.danger}`} disabled={busy || confirm !== 'DELETE'}>{busy ? 'Deleting…' : 'Delete account'}</button>
          {error && <p role="alert">{error}</p>}
        </form>}
  </main>;
}
