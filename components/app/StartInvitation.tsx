'use client';

import { useState, type ReactNode } from 'react';
import { NEW_DRAFT_KEY } from '@/lib/workspace-draft';

export default function StartInvitation({
  design,
  className = 'btn btn-primary',
  busyLabel = 'Starting…',
  children,
}: {
  design?: string;
  className?: string;
  busyLabel?: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ design }),
      });
      const body = (await response.json().catch(() => null)) as
        | { invitation?: { id: string }; error?: string }
        | null;
      if (!response.ok || !body?.invitation) {
        throw new Error(body?.error ?? 'Could not start that invitation.');
      }
      const id = body.invitation.id;
      try {
        window.sessionStorage.setItem(NEW_DRAFT_KEY, id);
      } catch {
        // Storage can be blocked; the fresh-document path still works.
      }
      // Give browser Back a document boundary for the editor's save warning.
      window.location.assign(`/app/i/${encodeURIComponent(id)}/edit`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not start that invitation.');
      setBusy(false);
    }
  }

  return (
    <span className="m-start">
      <button type="button" className={className} onClick={() => void start()} disabled={busy}>
        {busy ? busyLabel : children}
      </button>
      {error ? (
        <span className="m-error" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
