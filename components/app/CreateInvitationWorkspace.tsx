'use client';

import { useMemo, useState, type FormEvent } from 'react';
import InvitationCard from '@/components/InvitationCard';
import EnvelopeCard from '@/components/EnvelopeCard';
import { buildInvitation } from '@/lib/defaults';
import { NEW_DRAFT_KEY } from '@/lib/workspace-draft';
import EventVisibilityToggle from '@/components/app/EventVisibilityToggle';
import type { Invitation } from '@/lib/types';

type Visibility = NonNullable<Invitation['settings']['visibility']>;

export default function CreateInvitationWorkspace({
  design,
  signedIn,
  designs,
}: {
  design?: string;
  signedIn: boolean;
  designs: { slug: string; name: string; category: string }[];
}) {
  const initialDesign = designs.some((item) => item.slug === design) ? design! : designs[0]?.slug ?? 'gilded-arch';
  const [selectedDesign, setSelectedDesign] = useState(initialDesign);
  const designArtworks = useMemo(
    () => designs.map((item) => ({ ...item, artwork: buildInvitation(item.slug) })),
    [designs],
  );
  const initial = useMemo(() => buildInvitation(selectedDesign), [selectedDesign]);
  const [title, setTitle] = useState('');
  const [host, setHost] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [location, setLocation] = useState('');
  const [discoverabilityArea, setDiscoverabilityArea] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [view, setView] = useState<'card' | 'envelope'>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const invitation = structuredClone(initial);
    if (title.trim()) {
      const occasion = invitation.card.layers.find((layer) => layer.name === 'Occasion');
      if (occasion) {
        occasion.text = title.trim();
        occasion.visible = true;
      }
    } else {
      const occasion = invitation.card.layers.find((layer) => layer.name === 'Occasion');
      if (occasion) {
        occasion.text = '';
        occasion.visible = false;
      }
    }
    if (host.trim()) {
      invitation.title = host.trim();
      invitation.event.title = host.trim();
      invitation.event.host = host.trim();
      const hosts = invitation.card.layers.find((layer) => layer.name === 'Hosts');
      if (hosts) hosts.text = host.trim();
    }
    if (startsAt) {
      invitation.event.startsAt = startsAt;
      const date = invitation.card.layers.find((layer) => layer.name === 'Date');
      if (date) {
        date.text = new Intl.DateTimeFormat(undefined, {
          weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        }).format(new Date(startsAt));
      }
    }
    if (location.trim()) {
      invitation.event.location = location.trim();
      const venue = invitation.card.layers.find((layer) => layer.name === 'Venue');
      if (venue) venue.text = location.trim();
    }
    return invitation;
  }, [initial, title, host, startsAt, location]);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
        body: JSON.stringify({
          design: selectedDesign,
          quickSetup: true,
          title: host.trim(),
          occasion: title,
          host,
          startsAt: startsAtInstant,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          location,
          visibility,
          ...(visibility === 'public' && discoverabilityArea.trim()
            ? { discoverabilityArea: discoverabilityArea.trim() }
            : {}),
        }),
      });
      const body = await response.json().catch(() => null) as
        | { invitation?: { id: string }; error?: string }
        | null;
      if (!response.ok || !body?.invitation) throw new Error(body?.error ?? 'Could not start that invitation.');
      try { window.sessionStorage.setItem(NEW_DRAFT_KEY, body.invitation.id); } catch { /* Storage may be blocked. */ }
      window.location.assign(`/app/i/${encodeURIComponent(body.invitation.id)}`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not start that invitation.');
      setBusy(false);
    }
  }

  return (
    <div className="create-workspace">
      <form className="create-setup" onSubmit={start}>
        <div>
          <p className="create-eyebrow">QUICK SETUP</p>
          <h2>{design ? 'Make it yours' : 'Start with the essentials'}</h2>
          <p className="create-setup-intro">Add a few details and watch them appear on your invitation. Everything can be changed later.</p>
        </div>
        <label>Event title <span>Optional · main heading</span>
          <input value={host} onChange={(event) => setHost(event.target.value)} maxLength={100} placeholder="e.g. The Mayor" />
        </label>
        <label>Occasion <span>Optional · shown below the title</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} placeholder="e.g. Mayor’s 100th birthday" />
        </label>
        <label>Date and time <span>Optional</span>
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
        </label>
        <label>Location <span>Optional</span>
          <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={160} placeholder="Venue or neighborhood" />
        </label>
        <EventVisibilityToggle value={visibility} onChange={setVisibility} idPrefix="create-event-visibility" />
        {visibility === 'public' ? (
          <label>Public area <span>Optional · shown in Discover</span>
            <input value={discoverabilityArea} onChange={(event) => setDiscoverabilityArea(event.target.value)} maxLength={100} placeholder="City or neighborhood" />
          </label>
        ) : null}
        <button type="submit" className="btn btn-primary create-start" disabled={busy}>
          {busy ? 'Starting…' : 'Create draft & design card'}
        </button>
        {error ? <p className="m-error" role="alert">{error}</p> : null}
        <p className="create-recovery-note">
          {signedIn
            ? 'Your draft will be saved to your account, where you can manage it anytime.'
            : 'No account needed to begin. This browser keeps your draft for up to a year; create an account to claim it and keep it in your workspace.'}
        </p>
      </form>

      <section className="create-design-picker" aria-labelledby="create-design-title">
        <div className="create-design-heading">
          <div>
            <p className="create-eyebrow">CHOOSE A LOOK</p>
            <h2 id="create-design-title">Card designs</h2>
          </div>
          <span>{designs.length} designs</span>
        </div>
        <div className="create-design-list" role="group" aria-label="Choose a card design">
          {designArtworks.map((item) => {
            const selected = selectedDesign === item.slug;
            return (
              <button
                key={item.slug}
                type="button"
                className={`create-design-option${selected ? ' is-selected' : ''}`}
                aria-label={`Choose ${item.name}, ${item.category} design`}
                aria-pressed={selected}
                onClick={() => setSelectedDesign(item.slug)}
              >
                <span className="create-design-art"><InvitationCard inv={item.artwork} /></span>
                <span className="create-design-name">{item.name}</span>
                <span className="create-design-category">{item.category}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="create-preview" aria-label="Live invitation preview">
        <div className="create-preview-top">
          <div className="seg" role="group" aria-label="Preview surface">
            <button type="button" className={view === 'card' ? 'is-on' : ''} aria-pressed={view === 'card'} onClick={() => setView('card')}>Card</button>
            <button type="button" className={view === 'envelope' ? 'is-on' : ''} aria-pressed={view === 'envelope'} onClick={() => setView('envelope')}>Envelope</button>
          </div>
          <span>LIVE PREVIEW</span>
        </div>
        <div className={`create-preview-stage${view === 'envelope' ? ' is-envelope' : ''}`}>
          {view === 'card' ? (
            <div className="stage-solo"><InvitationCard inv={preview} /></div>
          ) : (
            <EnvelopeCard envelope={preview.envelope} designSlug={preview.designSlug} guestName="Guest name" monogram={preview.event.host} />
          )}
        </div>
        <p className="create-preview-caption">{view === 'card' ? 'Your invitation card' : 'The envelope guests will open'}</p>
      </section>
    </div>
  );
}
