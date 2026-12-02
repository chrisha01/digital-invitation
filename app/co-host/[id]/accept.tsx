'use client';

import { useState } from 'react';

export default function AcceptCoHost({ id, token, email, next }: {
  id: string; token: string; email: string; next: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(id)}/collaborators/accept`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      if (response.ok) {
        window.location.replace(`/app/i/${encodeURIComponent(id)}`);
        return;
      }
      const data = await response.json();
      setError(data.error);
    } catch {
      setError('Could not accept the invitation. Try again.');
    }
    setBusy(false);
  }

  async function switchAccount() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/signout', { method: 'POST' });
      if (!response.ok) throw new Error('Could not sign out');
      window.location.replace(`/signin?${new URLSearchParams({ next })}`);
    } catch {
      setError('Could not sign out. Try again.');
      setBusy(false);
    }
  }

  return (
    <form className="auth-card" onSubmit={accept}>
      <h1>Accept co-host invitation</h1>
      <p>Signed in as <strong>{email}</strong>. Accept only if the invitation was sent to this email.</p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <button className="btn btn-primary btn-wide" disabled={busy}>Accept invitation</button>
      <button className="btn btn-ghost btn-wide" type="button" disabled={busy} onClick={switchAccount}>Use a different account</button>
    </form>
  );
}
