'use client';

import { useMemo, useState, type FormEvent } from 'react';
import InvitationCard from '@/components/InvitationCard';
import EnvelopeCard from '@/components/EnvelopeCard';
import { buildInvitation } from '@/lib/defaults';
import { NEW_DRAFT_KEY } from '@/lib/workspace-draft';
import EventVisibilityToggle from '@/components/app/EventVisibilityToggle';
import type { Invitation } from '@/lib/types';

type Visibility = NonNullable<Invitation['settings']['visibility']>;
type DesignChoice = { slug: string; name: string; category: string; isNew?: boolean };

export default function CreateInvitationWorkspace({
  design,
  signedIn,
  designs,
}: {
  design?: string;
  signedIn: boolean;
  designs: DesignChoice[];
}) {
  const initialDesign = designs.some((item) => item.slug === design) ? design! : designs[0]?.slug ?? 'gilded-arch';
  const [selectedDesign, setSelectedDesign] = useState(initialDesign);
  const designArtworks = useMemo(
    () => designs.map((item) => ({ ...item, artwork: buildInvitation(item.slug) })),
    [designs],
  );
  const categories = useMemo(
    () => [...new Set(designs.map((item) => item.category))].sort((a, b) => a.localeCompare(b)),
    [designs],
  );
  const [designSearch, setDesignSearch] = useState('');
  const [designCategory, setDesignCategory] = useState('all');
  const visibleDesigns = useMemo(() => {
    const search = designSearch.trim().toLocaleLowerCase();
    return designArtworks.filter((item) =>
      (designCategory === 'all' || item.category === designCategory)
      && (!search || `${item.name} ${item.category}`.toLocaleLowerCase().includes(search)),
    );
  }, [designArtworks, designCategory, designSearch]);
  const initial = useMemo(() => buildInvitation(selectedDesign), [selectedDesign]);
  const [eventTitle, setEventTitle] = useState('');
  const [occasion, setOccasion] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [location, setLocation] = useState('');
  const [discoverabilityArea, setDiscoverabilityArea] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [view, setView] = useState<'card' | 'envelope'>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const invitation = structuredClone(initial);
    invitation.title = eventTitle.trim() || 'Untitled invitation';
    invitation.event.title = eventTitle.trim() || 'Your event';
    const heading = invitation.card.layers.find((layer) => layer.name === 'Hosts');
    if (heading) {
      heading.text = eventTitle.trim();
      heading.visible = Boolean(eventTitle.trim());
    }
    const occasionLayer = invitation.card.layers.find((layer) => layer.name === 'Occasion');
    if (occasionLayer) {
      occasionLayer.text = occasion.trim();
      occasionLayer.visible = Boolean(occasion.trim());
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
  }, [initial, eventTitle, occasion, startsAt, location]);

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
          title: eventTitle.trim(),
          occasion,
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
          <input value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} maxLength={100} placeholder="e.g. Tom & Jerry’s Birthday" />
        </label>
        <label>Occasion <span>Optional · shown below the title</span>
          <input value={occasion} onChange={(event) => setOccasion(event.target.value)} maxLength={100} placeholder="e.g. A celebration with friends" />
        </label>
        <label>Date and time <span>Optional</span>
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
        </label>
        <label>Location <span>Optional</span>
          <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={160} placeholder="Venue or neighborhood" />
        </label>
        <EventVisibilityToggle
          value={visibility}
          onChange={setVisibility}
          publicListingPending={!signedIn}
          idPrefix="create-event-visibility"
        />
        {visibility === 'public' ? (
          <label>Public area <span>Optional · shown in Discover</span>
            <input value={discoverabilityArea} onChange={(event) => setDiscoverabilityArea(event.target.value)} maxLength={100} placeholder="City or neighborhood" />
          </label>
        ) : null}
        <button type="submit" className="btn btn-primary create-start" disabled={busy}>
          {busy ? 'Creating draft…' : 'Create draft'}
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
          <span>{visibleDesigns.length === designs.length ? `${designs.length} designs` : `${visibleDesigns.length} of ${designs.length} designs`}</span>
        </div>
        <div className="create-design-filters">
          <label className="sr-only" htmlFor="create-design-search">Search card designs</label>
          <input
            id="create-design-search"
            className="input"
            type="search"
            value={designSearch}
            onChange={(event) => setDesignSearch(event.target.value)}
            placeholder="Search designs"
          />
          <label className="sr-only" htmlFor="create-design-category">Filter designs by style</label>
          <select
            id="create-design-category"
            className="input"
            value={designCategory}
            onChange={(event) => setDesignCategory(event.target.value)}
          >
            <option value="all">All styles</option>
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </div>
        <div className="create-design-list" role="group" aria-label="Choose a card design">
          {visibleDesigns.map((item) => {
            const selected = selectedDesign === item.slug;
            return (
              <button
                key={item.slug}
                type="button"
                className={`create-design-option${selected ? ' is-selected' : ''}`}
                aria-label={`Choose ${item.name}, ${item.category} design${item.isNew ? ', new' : ''}`}
                aria-pressed={selected}
                onClick={() => setSelectedDesign(item.slug)}
              >
                <span className="create-design-art"><InvitationCard inv={item.artwork} /></span>
                <span className="create-design-name">{item.name}</span>
                <span className="create-design-category">{item.category}</span>
                {item.isNew ? <span className="create-design-new-badge">New</span> : null}
              </button>
            );
          })}
        </div>
        {visibleDesigns.length === 0 ? <p className="create-design-empty">No designs match that search. Try another name or style.</p> : null}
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
            <EnvelopeCard envelope={preview.envelope} designSlug={preview.designSlug} guestName="Guest name" monogram={preview.event.host || preview.event.title} />
          )}
        </div>
        <p className="create-preview-caption">{view === 'card' ? 'Your invitation card' : 'The envelope guests will open'}</p>
      </section>
    </div>
  );
}
