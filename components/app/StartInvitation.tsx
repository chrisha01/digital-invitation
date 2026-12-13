'use client';

import { useState, type ReactNode } from 'react';
import { NEW_DRAFT_KEY } from '@/lib/workspace-draft';
import EventVisibilityToggle from '@/components/app/EventVisibilityToggle';
import type { Invitation } from '@/lib/types';

type Visibility = NonNullable<Invitation['settings']['visibility']>;

export default function StartInvitation({
  design,
  className = 'btn btn-primary',
  busyLabel = 'Starting…',
  quickSetup = false,
  children,
}: {
  design?: string;
  className?: string;
  busyLabel?: string;
  quickSetup?: boolean;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [occasion, setOccasion] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [location, setLocation] = useState('');
  const [discoverabilityArea, setDiscoverabilityArea] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const parsedStart = startsAt ? new Date(startsAt) : null;
      const startsAtInstant = parsedStart && !Number.isNaN(parsedStart.getTime())
        ? parsedStart.toISOString()
        : '';
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ design, ...(quickSetup ? {
          quickSetup: true,
          title: eventTitle.trim(),
          occasion,
          startsAt: startsAtInstant,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          location,
          visibility,
          ...(visibility === 'public' && discoverabilityArea.trim()
            ? { discoverabilityArea: discoverabilityArea.trim() }
            : {}),
        } : {}) }),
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
      window.location.assign(`/app/i/${encodeURIComponent(id)}`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not start that invitation.');
      setBusy(false);
    }
  }

  if (quickSetup) {
    return (
      <form className="m-quick-setup" onSubmit={(event) => { event.preventDefault(); void start(); }}>
        <p className="m-quick-setup-intro">Add the essentials now. You can fill in every detail and style the card later.</p>
        <label>
          Event title <span>Optional · main heading</span>
          <input value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} maxLength={100} placeholder="e.g. Tom & Jerry’s Birthday" />
        </label>
        <label>
          Occasion <span>Optional · shown below the title</span>
          <input value={occasion} onChange={(event) => setOccasion(event.target.value)} maxLength={100} placeholder="e.g. A celebration with friends" />
        </label>
        <label>
          Date and time <span>Optional</span>
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
        </label>
        <label>
          Location <span>Optional</span>
          <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={160} placeholder="Venue or neighborhood" />
        </label>
        <EventVisibilityToggle value={visibility} onChange={setVisibility} idPrefix="quick-event-visibility" />
        {visibility === 'public' ? (
          <label>
            Public area <span>Optional · shown in Discover</span>
            <input value={discoverabilityArea} onChange={(event) => setDiscoverabilityArea(event.target.value)} maxLength={100} placeholder="City or neighborhood" />
          </label>
        ) : null}
        <button type="submit" className={className} disabled={busy}>
          {busy ? busyLabel : children}
        </button>
        {error ? <span className="m-error" role="alert">{error}</span> : null}
      </form>
    );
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
