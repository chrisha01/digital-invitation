'use client';

import { useEffect, useRef, useState } from 'react';
import type { EventPageConfig, EventPageSection } from '@/lib/event-page';
import { eventPageItemId } from '@/lib/event-page-id';
import { localTimeToIso, zonedInputValue } from '@/lib/zoned-time';

type Update = (change: (current: EventPageConfig) => Partial<EventPageConfig>) => void;

function safeZone(zone?: string) {
  try {
    if (zone) { new Intl.DateTimeFormat('en', { timeZone: zone }).format(0); return zone; }
  } catch { /* Older events may have an invalid time zone. */ }
  return 'UTC';
}

function validDirectionsUrl(value: string) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

/** Keep a nonexistent daylight-saving time visible until it is corrected. */
function ZonedField({ label, value, zone, onChange }: {
  label: string; value: string; zone: string; onChange: (value: string) => void;
}) {
  const [wall, setWall] = useState(() => zonedInputValue(value, zone));
  const [error, setError] = useState('');
  const emitted = useRef(value);
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setWall(zonedInputValue(value, zone));
      setError('');
    }
  }, [value, zone]);
  return <label>{label}
    <input type="datetime-local" value={wall} aria-invalid={error ? true : undefined}
      onChange={e => {
        const next = e.target.value;
        setWall(next);
        try {
          const instant = localTimeToIso(next, zone);
          emitted.current = instant;
          setError('');
          onChange(instant);
        } catch (e) {
          emitted.current = '';
          setError(e instanceof Error ? e.message : 'Choose another time.');
          onChange('');
        }
      }} />
    {error && <span role="alert">{error}</span>}
  </label>;
}

/** Controls for the optional, structured parts of the guest experience. */
export default function EventPageExperienceEditor({ section, config, update, timeZone, hasEventEnd }: {
  section: Extract<EventPageSection, 'sessions' | 'venue' | 'recap'>;
  config: EventPageConfig; update: Update; timeZone?: string; hasEventEnd?: boolean;
}) {
  const zone = safeZone(timeZone);
  if (section === 'sessions') {
    const sessions = config.sessions ?? [];
    const patch = (id: string, values: Partial<typeof sessions[number]>) => update(c => ({
      sessions: (c.sessions ?? []).map(s => s.id === id ? { ...s, ...values } : s),
    }));
    return <>
      <p>Plan separate activities with dates and times. Times use {zone}.</p>
      {sessions.map((session, index) => <fieldset key={session.id}>
        <legend>Session {index + 1}</legend>
        <label>Title<input maxLength={100} value={session.title} onChange={e => patch(session.id, { title: e.target.value })} /></label>
        <ZonedField key={`${session.id}-start-${zone}`} label="Starts" value={session.startsAt} zone={zone} onChange={startsAt => patch(session.id, { startsAt })} />
        <ZonedField key={`${session.id}-end-${zone}`} label="Ends (optional)" value={session.endsAt} zone={zone} onChange={endsAt => patch(session.id, { endsAt })} />
        <label>Location (optional)<input maxLength={200} value={session.location} onChange={e => patch(session.id, { location: e.target.value })} /></label>
        <label>Details (optional)<textarea maxLength={1000} value={session.description} onChange={e => patch(session.id, { description: e.target.value })} /></label>
        {session.startsAt && session.endsAt && Date.parse(session.endsAt) <= Date.parse(session.startsAt) && <p role="alert">End time must be after the start time.</p>}
        <button type="button" onClick={() => update(c => ({ sessions: (c.sessions ?? []).filter(s => s.id !== session.id) }))}>Remove session</button>
      </fieldset>)}
      <button type="button" disabled={sessions.length >= 30} onClick={() => update(c => ({ sessions: [...(c.sessions ?? []), {
        id: eventPageItemId(), title: '', startsAt: '', endsAt: '', location: '', description: '',
      }] }))}>Add session</button>
    </>;
  }
  if (section === 'venue') {
    const venue = config.venue ?? { address: '', directionsUrl: '', parking: '', accessibility: '', arrival: '' };
    const patch = (key: keyof typeof venue, value: string) => update(c => ({ venue: {
      ...(c.venue ?? { address: '', directionsUrl: '', parking: '', accessibility: '', arrival: '' }), [key]: value,
    } }));
    return <>
      <p>Help guests find the venue and arrive comfortably. Set this section to invited guests if the address is private.</p>
      <label>Street address<input maxLength={500} value={venue.address} onChange={e => patch('address', e.target.value)} /></label>
      <label>Directions link (optional)<input type="url" maxLength={2048} placeholder="https://maps.google.com/…" value={venue.directionsUrl}
        aria-invalid={!validDirectionsUrl(venue.directionsUrl) || undefined} onChange={e => patch('directionsUrl', e.target.value)} />
        {!validDirectionsUrl(venue.directionsUrl) && <span role="alert">Enter a full http or https link without login credentials.</span>}
      </label>
      <label>Parking<textarea maxLength={500} value={venue.parking} onChange={e => patch('parking', e.target.value)} /></label>
      <label>Accessibility<textarea maxLength={500} value={venue.accessibility} onChange={e => patch('accessibility', e.target.value)} /></label>
      <label>Arrival instructions<textarea maxLength={1000} value={venue.arrival} onChange={e => patch('arrival', e.target.value)} /></label>
    </>;
  }
  const recap = config.recap ?? { enabled: false, title: '', message: '' };
  const patch = (values: Partial<typeof recap>) => update(c => ({ recap: {
    ...(c.recap ?? { enabled: false, title: '', message: '' }), ...values,
  } }));
  return <>
    <label><input type="checkbox" checked={recap.enabled} onChange={e => patch({ enabled: e.target.checked })} /> Show recap after the event</label>
    <p>The recap appears after the event ends. Add photos in Gallery to share highlights.</p>
    {!hasEventEnd && <p role="status">Set an end time on the invitation to schedule the recap.</p>}
    {recap.enabled && <>
      <label>Recap title (optional)<input maxLength={100} value={recap.title} placeholder="Thank you for joining us" onChange={e => patch({ title: e.target.value })} /></label>
      <label>Message<textarea maxLength={1500} value={recap.message} onChange={e => patch({ message: e.target.value })} /></label>
    </>}
  </>;
}
