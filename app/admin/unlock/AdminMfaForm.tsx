'use client';

import { useState, type FormEvent } from 'react';

export default function AdminMfaForm() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(undefined);
    setCode('');
    try {
      const response = await fetch('/api/admin/unlock', {
        method: 'POST',
        redirect: 'manual',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      // Success is the only redirect emitted by this same-origin endpoint.
      if (response.type === 'opaqueredirect') {
        window.location.replace('/admin');
        return;
      }
      if (response.status === 429) {
        setError('Too many attempts. Wait a few minutes before trying again.');
      } else if (response.status === 401) {
        setError('Code not accepted. Try a new code, or sign in again if your session expired.');
      } else {
        setError('Verification is unavailable. Try again shortly.');
      }
    } catch {
      setError('Network problem. Try again shortly.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="auth-card" method="post" action="/api/admin/unlock" onSubmit={submit}>
      <h1>Verify admin access</h1>
      <p className="muted small">Enter the six-digit code from your authenticator app.</p>
      <label className="field">
        <span className="field-label">Authenticator code</span>
        <input className="input" value={code} onChange={(event) => setCode(event.target.value)}
          type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
          maxLength={6} required disabled={busy} />
      </label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="btn btn-primary btn-wide" type="submit" disabled={busy}>
        {busy ? 'Verifying…' : 'Verify'}
      </button>
    </form>
  );
}
