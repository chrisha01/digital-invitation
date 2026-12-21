'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { localTimeToIso } from '@/lib/zoned-time';
import { openNewDraft } from '@/lib/workspace-draft';
import EventAssist from './EventAssist';
import type { EventSuggestion } from '@/lib/ai-event';


export default function StartInvitation({
  design,
  className = 'btn btn-primary',
  busyLabel = 'Starting…',
  quickSetup = false,
  defaultTimeZone,
  children,
}: {
  design?: string;
  className?: string;
  busyLabel?: string;
  quickSetup?: boolean;
  defaultTimeZone?: string;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState('');
  const [occasion, setOccasion] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [timeZone, setTimeZone] = useState(defaultTimeZone ?? 'UTC');
  useEffect(() => {
    if (!defaultTimeZone) setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [defaultTimeZone]);
  const [location, setLocation] = useState('');
  const [aiDetails, setAiDetails] = useState<EventSuggestion | null>(null);

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const startsAtInstant = localTimeToIso(startsAt, timeZone);
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ design: aiDetails?.design || design, ...(quickSetup ? {
          quickSetup: true,
          title: eventTitle.trim(),
          occasion,
          startsAt: startsAtInstant,
          timeZone,
          location,
          ...(aiDetails ? { description: aiDetails.description, dressCode: aiDetails.dressCode,
            guestInfo: { giftNote: aiDetails.giftNote } } : {}),
          visibility: 'private',
        } : {}) }),
      });
      const body = (await response.json().catch(() => null)) as
        | { invitation?: { id: string }; error?: string }
        | null;
      if (!response.ok || !body?.invitation) {
        throw new Error(body?.error ?? 'Could not start that invitation.');
      }
      openNewDraft(body.invitation.id);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not start that invitation.');
      setBusy(false);
    }
  }

  if (quickSetup) {
    return (
      <form className="m-quick-setup" onSubmit={(event) => { event.preventDefault(); void start(); }}>
        <p className="m-quick-setup-intro">Add the essentials now. You can fill in every detail and style the card later.</p>
        <EventAssist timeZone={timeZone} onApply={suggestion => {
          setEventTitle(suggestion.title); setOccasion(suggestion.occasion); setStartsAt(suggestion.startsAtLocal);
          setLocation(suggestion.location); setAiDetails(suggestion);
        }} />
        <label>
          Event title <span>Optional · main heading</span>
          <input value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} maxLength={100} placeholder="e.g. Maya’s 30th Birthday" />
        </label>
        <label>
          Occasion <span>Optional · shown below the title</span>
          <input value={occasion} onChange={(event) => setOccasion(event.target.value)} maxLength={100} placeholder="e.g. Birthday celebration" />
        </label>
        <label>
          Date and time <span>Optional · {timeZone.replaceAll('_', ' ')}</span>
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          {!startsAt && <span>Example · June 20, 3:00 PM</span>}
        </label>
        <label>
          Location <span>Optional</span>
          <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={160} placeholder="e.g. The Garden House, Manila" />
        </label>
        <p className="m-meta">Invitations stay private. Letter and Suite hosts can publish an Event Page separately.</p>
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
