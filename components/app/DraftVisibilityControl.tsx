'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Invitation } from '@/lib/types';
import EventVisibilityToggle from './EventVisibilityToggle';

type Visibility = NonNullable<Invitation['settings']['visibility']>;

export default function DraftVisibilityControl({ invitation }: { invitation: Invitation }) {
  const router = useRouter();
  const [visibility, setVisibility] = useState<Visibility>(invitation.settings.visibility ?? 'link-only');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function save(next: Visibility) {
    if (busy || next === visibility) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(invitation.id)}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...invitation,
          settings: { ...invitation.settings, visibility: next },
        }),
      });
      const body = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? 'Could not update event visibility.');
      setVisibility(next);
      setSaved(true);
      router.refresh();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not update event visibility.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="draft-visibility-control">
      <EventVisibilityToggle
        value={visibility}
        onChange={(next) => void save(next)}
        disabled={busy}
        idPrefix={`draft-visibility-${invitation.id}`}
      />
      {busy ? <p className="m-meta" role="status">Saving visibility…</p> : null}
      {saved ? <p className="draft-visibility-saved" role="status">Visibility saved.</p> : null}
      {error ? <p className="m-error" role="alert">{error}</p> : null}
      {visibility === 'private' ? <p className="m-meta">Add guests below, then share their signed personal invitation links.</p> : null}
    </div>
  );
}
