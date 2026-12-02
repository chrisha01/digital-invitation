'use client';

import { useState } from 'react';

export default function SignOutButton({ next = '/' }: { next?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/auth/signout', { method: 'POST', redirect: 'error' });
      const status = await response.json();
      if (!(response.ok && status?.ok === true) && !(response.status === 503 && status?.signedOutLocally === true)) {
        throw new Error('Sign-out not confirmed');
      }
      // Discard the authenticated router cache and read the new session state.
      window.location.replace(next);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <span className="m-start">
      <button type="button" className="btn btn-ghost btn-small" onClick={signOut} disabled={busy}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
      {error ? <span className="m-error" role="alert">Could not confirm sign out. Please try again.</span> : null}
    </span>
  );
}
