'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { localTimeToIso } from '@/lib/zoned-time';
import InvitationCard from '@/components/InvitationCard';
import EnvelopeCard from '@/components/EnvelopeCard';
import { buildInvitation } from '@/lib/defaults';
import { openNewDraft } from '@/lib/workspace-draft';
import EventAssist from './EventAssist';
import type { EventSuggestion } from '@/lib/ai-event';

type DesignChoice = { slug: string; name: string; category: string; isNew?: boolean };

export default function CreateInvitationWorkspace({
  design,
  signedIn,
  designs,
  defaultTimeZone,
}: {
  design?: string;
  signedIn: boolean;
  designs: DesignChoice[];
  defaultTimeZone?: string;
}) {
  const initialDesign = designs.some((item) => item.slug === design) ? design! : designs[0]?.slug ?? 'gilded-arch';
  const [selectedDesign, setSelectedDesign] = useState(initialDesign);
  const categories = useMemo(
    () => [...new Set(designs.map((item) => item.category))].sort((a, b) => a.localeCompare(b)),
    [designs],
  );
  const [designSearch, setDesignSearch] = useState('');
  const [designCategory, setDesignCategory] = useState('all');
  const [designLimit, setDesignLimit] = useState(12);
  const [previewOpen, setPreviewOpen] = useState(true);
  const visibleDesigns = useMemo(() => {
    const search = designSearch.trim().toLocaleLowerCase();
    return designs.filter((item) =>
      (designCategory === 'all' || item.category === designCategory)
      && (!search || `${item.name} ${item.category}`.toLocaleLowerCase().includes(search)),
    );
  }, [designs, designCategory, designSearch]);
  const designArtworks = useMemo(() => visibleDesigns.slice(0, designLimit)
    .map(item => ({ ...item, artwork: buildInvitation(item.slug) })), [visibleDesigns, designLimit]);
  const selectedName = designs.find(item => item.slug === selectedDesign)?.name ?? 'Selected design';
  const initial = useMemo(() => buildInvitation(selectedDesign), [selectedDesign]);
  const [eventTitle, setEventTitle] = useState('');
  const [occasion, setOccasion] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [timeZone, setTimeZone] = useState(defaultTimeZone ?? 'UTC');
  useEffect(() => {
    if (!defaultTimeZone) setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [defaultTimeZone]);
  const [location, setLocation] = useState('');
  const [aiDetails, setAiDetails] = useState<EventSuggestion | null>(null);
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
    if (startsAt && Number.isFinite(new Date(startsAt).getTime())) {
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
    // These values are for the preview only and never enter the create request.
    const date = startsAt ? new Date(startsAt) : null;
    const validDate = date && Number.isFinite(date.getTime()) ? date : null;
    const values: Record<string, string> = {
      Hosts: eventTitle.trim() || 'Maya’s 30th Birthday',
      Occasion: occasion.trim() || 'Birthday celebration',
      Date: validDate ? new Intl.DateTimeFormat(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(validDate) : 'June 20, 2027',
      Time: validDate ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(validDate) : '3:00 PM',
      Venue: location.trim() || 'The Garden House, Manila',
      Address: location.trim() ? '' : '12 Garden Street, Manila',
      Note: '',
    };
    invitation.title = invitation.event.title = values.Hosts;
    for (const layer of invitation.card.layers) {
      if (layer.name in values) { layer.text = values[layer.name]; layer.visible = Boolean(layer.text); }
    }
    return invitation;
  }, [initial, eventTitle, occasion, startsAt, location]);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const startsAtInstant = localTimeToIso(startsAt, timeZone);
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          design: selectedDesign,
          quickSetup: true,
          title: eventTitle.trim(),
          occasion,
          startsAt: startsAtInstant,
          timeZone,
          location,
          ...(aiDetails ? { description: aiDetails.description, dressCode: aiDetails.dressCode,
            guestInfo: { giftNote: aiDetails.giftNote } } : {}),
          visibility: 'private',
        }),
      });
      const body = await response.json().catch(() => null) as
        | { invitation?: { id: string }; error?: string }
        | null;
      if (!response.ok || !body?.invitation) throw new Error(body?.error ?? 'Could not start that invitation.');
      openNewDraft(body.invitation.id);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not start that invitation.');
      setBusy(false);
    }
  }

  return (
    <div className="create-workspace">
      <form className="create-setup" onSubmit={start}>
        <div>
          <p className="create-eyebrow">Invitation studio</p>
          <h2>Event details</h2>
          <p className="create-setup-intro">Add what you know. Your preview updates as you type.</p>
        </div>
        <EventAssist timeZone={timeZone} designs={designs} onApply={suggestion => {
          setEventTitle(suggestion.title); setOccasion(suggestion.occasion); setStartsAt(suggestion.startsAtLocal);
          setLocation(suggestion.location); setAiDetails(suggestion);
          if (designs.some(item => item.slug === suggestion.design)) setSelectedDesign(suggestion.design);
        }} />
        <label>Event title
          <input value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} maxLength={100} placeholder="e.g. Maya’s 30th Birthday" />
        </label>
        <label>Occasion
          <input value={occasion} onChange={(event) => setOccasion(event.target.value)} maxLength={100} placeholder="e.g. Birthday celebration" />
        </label>
        <label>Date and time
          <span className="create-field-hint">Time zone · {timeZone.replaceAll('_', ' ')}</span>
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          {!startsAt && <span className="create-field-hint">Example · June 20, 3:00 PM</span>}
        </label>
        <label>Location
          <input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={160} placeholder="e.g. The Garden House, Manila" />
        </label>
        <p className="create-field-hint">Invitations stay private. Letter and Suite hosts can publish a public Event Page separately.</p>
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
            onChange={(event) => { setDesignSearch(event.target.value); setDesignLimit(12); }}
            placeholder="Search designs"
          />
          <label className="sr-only" htmlFor="create-design-category">Filter designs by style</label>
          <select
            id="create-design-category"
            className="input"
            value={designCategory}
            onChange={(event) => { setDesignCategory(event.target.value); setDesignLimit(12); }}
          >
            <option value="all">All styles</option>
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </div>
        <div className="create-design-list" role="group" aria-label="Choose a card design">
          {designArtworks.map((item) => {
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
                <span className="create-design-art" aria-hidden="true"><InvitationCard inv={item.artwork} /></span>
                <span className="create-design-name">{item.name}</span>
                <span className="create-design-category">{item.category}</span>
                {item.isNew ? <span className="create-design-new-badge">New</span> : null}
              </button>
            );
          })}
        </div>
        {visibleDesigns.length === 0 ? <p className="create-design-empty">No designs match that search. Try another name or style.</p> : null}
        {designLimit < visibleDesigns.length && <button type="button" className="btn btn-ghost create-more-designs"
          onClick={() => setDesignLimit(limit => limit + 12)}>Show more designs</button>}
        <div className="create-gallery-selection" aria-live="polite">
          <span>Selected · {selectedName}</span><a href="#create-live-preview" onClick={() => setPreviewOpen(true)}>View preview</a>
        </div>
      </section>

      <section id="create-live-preview" className="create-preview" aria-label="Live invitation preview">
        <div className="create-preview-top">
          <div><p className="create-eyebrow">Live preview</p><h2>{selectedName}</h2></div>
          <button type="button" className="create-preview-collapse" aria-expanded={previewOpen}
            aria-label={previewOpen ? 'Hide preview' : 'Show preview'}
            onClick={() => setPreviewOpen(value => !value)}>{previewOpen ? 'Hide preview' : 'Show preview'}</button>
        </div>
        {previewOpen && <>
        <div className="create-preview-controls">
          <div className="seg" role="group" aria-label="Preview surface">
            <button type="button" className={view === 'card' ? 'is-on' : ''} aria-pressed={view === 'card'} onClick={() => setView('card')}>Card</button>
            <button type="button" className={view === 'envelope' ? 'is-on' : ''} aria-pressed={view === 'envelope'} onClick={() => setView('envelope')}>Envelope</button>
          </div>
          <a href="#create-design-title">Browse designs</a>
        </div>
        <div className={`create-preview-stage${view === 'envelope' ? ' is-envelope' : ''}`}>
          {view === 'card' ? (
            <div className="stage-solo"><InvitationCard inv={preview} /></div>
          ) : (
            <EnvelopeCard envelope={preview.envelope} designSlug={preview.designSlug} guestName="Guest name" monogram={preview.event.host || preview.event.title} />
          )}
        </div>
        <p className="create-preview-note">Example details appear until you enter your own.</p>
        </>}
      </section>
    </div>
  );
}
