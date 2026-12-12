'use client';

import { useState } from 'react';

export default function ClaimDraftAction({ invitationId, className = 'btn btn-ghost' }: {
  invitationId: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function claim() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(invitationId)}/claim`, {
        method: 'POST',
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (response.status === 401) {
        const next = `/app/i/${encodeURIComponent(invitationId)}`;
        window.location.assign(`/signin?next=${encodeURIComponent(next)}`);
        return;
      }
      if (!response.ok) throw new Error(body?.error ?? 'Could not claim this draft. Please try again.');
      window.location.assign(`/app/i/${encodeURIComponent(invitationId)}`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not claim this draft. Please try again.');
      setBusy(false);
    }
  }

  return (
    <span className="claim-draft-action">
      <button type="button" className={className} onClick={() => void claim()} disabled={busy}>
        {busy ? 'Claiming…' : 'Claim draft'}
      </button>
      {error ? <span className="claim-draft-error" role="alert">{error}</span> : null}
    </span>
  );
}
