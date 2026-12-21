'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authPageHref } from '@/lib/auth-destination';

export default function VerifyForm({ token, next }: { token?: string; next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/verify/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? 'That link did not work.');
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError('Network problem — please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resend(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, next }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? 'That did not work.');
        return;
      }
      setSent(true);
    } catch {
      setError('Network problem — please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (token) {
    return (
      <form className="auth-card" onSubmit={confirm}>
        <h1>Confirm your email</h1>
        <p className="muted small">
          Set your password to confirm this address and sign in. This link works once and expires in 24 hours.
        </p>
        <label className="field">
          <span className="field-label">Password</span>
          <input className="input" type="password" autoComplete="new-password"
            minLength={8} maxLength={200} required value={password}
            onChange={(event) => setPassword(event.target.value)} />
        </label>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-primary btn-wide" disabled={busy}>
          {busy ? 'Continuing…' : 'Confirm and sign in'}
        </button>
        <a className="muted small" href={authPageHref('/signin', next)}>
          Back to sign in
        </a>
      </form>
    );
  }

  return (
    <form className="auth-card" onSubmit={resend}>
      <h1>Send the confirmation link again</h1>
      <p className="muted small">
        Enter the email on your account and we will make a new one-time link to confirm it.
      </p>
      <label className="field">
        <span className="field-label">Email</span>
        <input
          className="input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
      </label>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {sent ? (
        <p className="muted small" role="status">
          If that email has an unconfirmed account, a new link is on its way. Check the inbox and the
          spam folder.
        </p>
      ) : null}
      <button className="btn btn-primary btn-wide" disabled={busy}>
        {busy ? 'Sending…' : 'Send the link'}
      </button>
      <a className="muted small" href={authPageHref('/signin', next)}>
        Back to sign in
      </a>
    </form>
  );
}
