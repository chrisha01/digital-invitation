'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Invitation } from '@/lib/types';

export default function PendingDraftPrompt({ invitation }: { invitation: Invitation }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = invitation.title || invitation.event.title || 'Untitled invitation';

  async function discard() {
    if (busy || !window.confirm('Discard this draft? This permanently deletes it and starts a new invitation.')) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(invitation.id)}`, { method: 'DELETE' });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? 'Could not discard this draft.');
      window.location.reload();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not discard this draft.');
      setBusy(false);
    }
  }

  return (
    <section className="m-panel" aria-labelledby="pending-draft-title">
      <p className="m-eyebrow">Draft already in progress</p>
      <h2 id="pending-draft-title">Continue where you left off?</h2>
      <p>Your current draft, <strong>{title}</strong>, is saved in this browser.</p>
      <div className="m-action-grid">
        <Link className="btn btn-primary" href={`/app/i/${encodeURIComponent(invitation.id)}`}>
          Continue this draft
        </Link>
        <button className="btn btn-ghost" type="button" onClick={() => void discard()} disabled={busy}>
          {busy ? 'Discarding…' : 'Discard and start fresh'}
        </button>
      </div>
      {error ? <p className="m-error" role="alert">{error}</p> : null}
    </section>
  );
}
