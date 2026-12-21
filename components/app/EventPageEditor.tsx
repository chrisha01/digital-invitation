'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import GatherlyIcon from '@/components/GatherlyIcon';
import EventPageView, { SECTION_LABELS, type EventPageContext } from '@/components/EventPageView';
import GuestDiscussion from '@/components/GuestDiscussion';
import EventPageShare from './EventPageShare';
import EventPageExtrasEditor from './EventPageExtrasEditor';
import EventPageExperienceEditor from './EventPageExperienceEditor';
import EventPageRequestManager from './EventPageRequestManager';
import EventPageGuestPreview from './EventPageGuestPreview';
import { useEventPageDraft } from './useEventPageDraft';
import type { GuestGift } from '@/lib/types';
import { EVENT_PAGE_PRESETS, applyEventPagePreset } from '@/lib/event-page-presets';
import { getEventPageReadiness } from '@/lib/event-page-readiness';
import { backgroundImageControls, DEFAULT_BACKGROUND_TINT, eventPageSections, isEventBackgroundImage, parseEventPage, type EventPageConfig, type EventPageDetails, type EventPageSection, type EventPageState } from '@/lib/event-page';
import { EVENT_PAGE_THEMES, EVENT_THEME_GROUPS, eventPageThemeStyle, eventThemeGroup, type EventThemeGroup } from '@/lib/event-page-themes';
import { EVENT_PAGE_LAYOUT_OPTIONS, EVENT_PAGE_FONT_OPTIONS, EVENT_PAGE_BODY_FONT_OPTIONS, eventPageFontStyle } from '@/lib/event-page-appearance';
import { uploadImage } from '@/lib/upload-image';
import { getEventPageIssue } from '@/lib/event-page-validation';
import { eventPageItemId } from '@/lib/event-page-id';
import { publicEventPageConfig } from '@/lib/event-page-access';
import styles from './EventPageEditor.module.css';

type Selection = 'overview' | 'appearance' | 'presets' | 'background' | 'visibility' | 'discussion' | EventPageSection;

function HistoryIcon({ redo = false }: { redo?: boolean }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={redo ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12" />
  </svg>;
}

const SECTION_GROUPS: Record<EventPageSection, string> = {
  schedule: 'Essentials', location: 'Essentials', details: 'Guest information', links: 'Guest information',
  faqs: 'Guest information', updates: 'Guest information', registry: 'Extras', dressCode: 'Extras',
  travel: 'Extras', gallery: 'Extras',
  sessions: 'Essentials', venue: 'Essentials', recap: 'Extras',
};

export default function EventPageEditor({ id, initial, event, owner, invitationDetails, invitationGift, embedded = false }: {
  id: string; initial: EventPageState; event: EventPageContext; owner: boolean;
  invitationDetails: EventPageDetails;
  invitationGift?: { note?: string; url?: string; image?: string; gifts?: GuestGift[] };
  embedded?: boolean;
}) {
  const { page, draft, setDraft, dirty, busy, message, setMessage, error, setError,
    autoSaveStatus, save: persist, undo, redo, canUndo, canRedo } = useEventPageDraft(id, initial);
  const [selected, setSelected] = useState<Selection>('overview');
  const [themeGroup, setThemeGroup] = useState<EventThemeGroup>(() => eventThemeGroup(initial.draft.background ?? 'default'));
  const [width, setWidth] = useState<'wide' | 'phone'>('wide');
  const [previewAudience, setPreviewAudience] = useState<'public' | 'invited'>('public');
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const [guestPreview, setGuestPreview] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [issue, setIssue] = useState<ReturnType<typeof getEventPageIssue>>(null);
  const [locationNotice, setLocationNotice] = useState('');
  const [uploading, setUploading] = useState(false);
  const openNativeGuests = embedded ? () => {
    const bridge = (window as Window & { ReactNativeWebView?: { postMessage: (value: string) => void } }).ReactNativeWebView;
    bridge?.postMessage(JSON.stringify({ type: 'open-guests' }));
  } : undefined;
  useEffect(() => {
    if (!embedded) return;
    const bridge = (window as Window & { ReactNativeWebView?: { postMessage: (value: string) => void } }).ReactNativeWebView;
    bridge?.postMessage(JSON.stringify({ type: 'editor-state', dirty, busy: busy || uploading }));
  }, [embedded, dirty, busy, uploading]);
  const [hexInput, setHexInput] = useState(initial.draft.customBackground?.color ?? '#e9ddc7');
  const sectionHeading = useRef<HTMLHeadingElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const editScroll = useRef(0);
  const mobileScroll = useRef<'preview' | 'restore' | null>(null);
  const focusSection = useRef(false);
  const readiness = getEventPageReadiness(draft, event);
  const checklistRef = useRef<HTMLDivElement>(null);
  const sections = eventPageSections(draft);
  const groupRuns = sections.map(key => SECTION_GROUPS[key]).filter((group, index, groups) => index === 0 || group !== groups[index - 1]);
  const showGroups = new Set(groupRuns).size === groupRuns.length;
  const hidden = new Set(draft.hiddenSections ?? []);
  if (!draft.showUpdates) hidden.add('updates');
  const details: EventPageDetails = draft.details ?? { dressCode: '', parking: '', accessibility: '', travel: '' };

  function change(patch: Partial<EventPageConfig>) {
    setDraft(old => ({ ...old, ...patch })); setMessage('');
    if (autoSaveStatus !== 'error' && autoSaveStatus !== 'conflict') setError('');
    setIssue(null);
  }
  function updateExtras(update: (current: EventPageConfig) => Partial<EventPageConfig>) {
    setDraft(old => ({ ...old, ...update(old) })); setMessage('');
    if (autoSaveStatus !== 'error' && autoSaveStatus !== 'conflict') setError('');
    setIssue(null);
  }
  const custom = draft.customBackground ?? { color: '#e9ddc7', fit: 'cover' as const };
  const imageControls = backgroundImageControls(custom);
  async function uploadBackground(file: File) {
    setUploading(true); setMessage(''); setIssue(null);
    if (autoSaveStatus !== 'error' && autoSaveStatus !== 'conflict') setError('');
    try {
      const image = await uploadImage(file);
      if (!isEventBackgroundImage(image)) throw new Error('Background uploads require image storage to be configured.');
      setDraft(old => ({
        ...old, background: 'custom',
        customBackground: { ...(old.customBackground ?? { color: '#e9ddc7', fit: 'cover' }), image },
      }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not upload the background.'); }
    finally { setUploading(false); }
  }
  function themeLabel(theme: typeof EVENT_THEME_GROUPS[EventThemeGroup][number]) {
    return theme === 'default' ? 'Gatherly default' : theme === 'custom' ? 'Your background' : EVENT_PAGE_THEMES[theme].label;
  }
  function toggleSection(key: EventPageSection, visible: boolean) {
    const next = new Set(hidden);
    if (visible) next.delete(key); else next.add(key);
    change({ hiddenSections: [...next], showUpdates: !next.has('updates') });
  }
  function moveSection(key: EventPageSection, direction: -1 | 1) {
    const next = [...sections], index = next.indexOf(key), target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    change({ sectionOrder: next });
  }
  useEffect(() => {
    if (window.location.hash === '#discussion') setSelected('discussion');
  }, []);
  useEffect(() => {
    if (!checklistOpen) return;
    checklistRef.current?.focus({ preventScroll: true });
    checklistRef.current?.scrollIntoView({ block: 'start' });
  }, [checklistOpen]);
  async function save(action: 'save' | 'publish' | 'unpublish') {
    if (action === 'publish') {
      const found = getEventPageIssue(draft);
      if (found || !parseEventPage(draft)) {
        const problem = found ?? { section: 'overview' as const, message: 'Check the page settings before saving.' };
        setError(''); setIssue(problem); setMessage(''); setChecklistOpen(false); edit(problem.section);
        return;
      }
    }
    setIssue(null);
    const saved = await persist(action);
    if (saved && action === 'publish') setChecklistOpen(false);
  }
  function edit(key: Selection) {
    if (sections.includes(key as EventPageSection)) setSectionsOpen(true);
    focusSection.current = true;
    setChecklistOpen(false);
    setSelected(key); setMobileView('edit');
    // Also handle selecting the section that is already open.
    requestAnimationFrame(() => {
      if (!focusSection.current || !sectionHeading.current) return;
      focusSection.current = false;
      focusEditor();
    });
  }
  function focusEditor() {
    const heading = sectionHeading.current;
    if (!heading) return;
    const target = heading.parentElement?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? heading;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }
  function fieldProps(field: string) {
    return issue?.field === field ? { 'aria-invalid': true as const, 'aria-describedby': `event-error-${field}` } : {};
  }
  function fieldError(field: string) {
    return issue?.field === field ? <span id={`event-error-${field}`} className={styles.fieldError} role="alert">{issue.message}</span> : null;
  }
  function editFromPreview(key: EventPageSection) { edit(key); }
  function switchMobileView() {
    if (mobileView === 'edit') {
      editScroll.current = window.scrollY;
      mobileScroll.current = 'preview';
      setMobileView('preview');
    } else {
      mobileScroll.current = 'restore';
      setMobileView('edit');
    }
  }
  useEffect(() => {
    if (mobileScroll.current === 'preview' && mobileView === 'preview') {
      mobileScroll.current = null;
      previewRef.current?.scrollIntoView({ block: 'start' });
    } else if (mobileScroll.current === 'restore' && mobileView === 'edit') {
      mobileScroll.current = null;
      window.scrollTo({ top: editScroll.current });
    }
  }, [mobileView]);
  useEffect(() => {
    if (!focusSection.current || mobileView !== 'edit' || !sectionHeading.current) return;
    focusSection.current = false;
    focusEditor();
  }, [selected, mobileView, issue]);
  function setPublicLocation() {
    if (!navigator.geolocation) { setLocationNotice('Location is unavailable in this browser.'); return; }
    setLocationNotice('Getting location…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      change({ publicLocation: {
        latitude: Math.round(coords.latitude * 100) / 100,
        longitude: Math.round(coords.longitude * 100) / 100,
      } });
      setLocationNotice('Approximate location set.');
    }, () => setLocationNotice('Could not get your location. Check browser permissions.'), { timeout: 12000 });
  }
  function sectionFields() {
    switch (selected) {
      case 'presets': return <>
        <p>Apply a starting style to the layout, fonts, background and cover. Your content and access settings stay as they are.</p>
        <div className={styles.presetGrid}>
          {EVENT_PAGE_PRESETS.map(preset => <button key={preset.id} type="button" className={styles.presetButton} onClick={() => {
            change(applyEventPagePreset(draft, preset.id));
            setThemeGroup(eventThemeGroup(preset.background));
          }}><strong>{preset.label}</strong><span>{preset.description}</span></button>)}
        </div>
      </>;
      case 'visibility': return <>
        <label className={styles.visibilitySwitch}>
          <span>Make Event Page public</span>
          <input type="checkbox" role="switch" checked={draft.visibility === 'public'}
            onChange={e => change({ visibility: e.target.checked ? 'public' : 'private',
              ...(e.target.checked ? { showUpdates: false } : { allowRequests: false }),
              ...(e.target.checked && (draft.cover === 'card' || draft.cover === 'backdrop') ? { cover: 'theme' } : {}) })} />
        </label>
        <p>{draft.visibility === 'public'
          ? 'Anyone can find this published Event Page in Discover. The invitation card and envelope stay private.'
          : 'Only you, co-hosts and invited guests with personal links can open the published Event Page.'}</p>
        {draft.visibility === 'public' && <>
          <p>The event date, page content and selected background are public. Add a public area and host name only if you want them shown. Host updates are off until you enable them in Sections.</p>
          <label>Public city or area
            <input maxLength={100} placeholder="e.g. Brooklyn, New York" value={draft.publicArea ?? ''}
              onChange={e => change({ publicArea: e.target.value })} />
          </label>
          <label>Public host name
            <input maxLength={100} placeholder="Optional" value={draft.publicHost ?? ''}
              onChange={e => change({ publicHost: e.target.value })} />
          </label>
          <p>For Nearby discovery, set an approximate venue location while you are there. Coordinates are rounded and never displayed.</p>
          <button type="button" onClick={setPublicLocation}>Set approximate location</button>
          {draft.publicLocation && <button type="button" onClick={() => {
            change({ publicLocation: undefined }); setLocationNotice('Location removed.');
          }}>Remove location</button>}
          {locationNotice && <p role="status">{locationNotice}</p>}
          <label className={styles.visibilitySwitch}>
            <span>Accept RSVP requests</span>
            <input type="checkbox" role="switch" checked={draft.allowRequests === true}
              onChange={e => change({ allowRequests: e.target.checked })} />
          </label>
          <p>Visitors can request an invitation. You review requests before sharing a personal link.</p>
        </>}
        <p>Visibility changes take effect when the owner publishes or updates the live page.</p>
      </>;
      case 'overview': return <>
        <label>Page title<input {...fieldProps('title')} maxLength={100} value={draft.title} onChange={e => change({ title: e.target.value })} />{fieldError('title')}</label>
        <label>Introduction<textarea maxLength={1500} value={draft.description} onChange={e => change({ description: e.target.value })} /></label>
        <label>Cover<select value={draft.cover} onChange={e => change({ cover: e.target.value as EventPageConfig['cover'] })}>
          <option value="theme">Theme colors</option><option value="garden">Garden illustration</option>
          {draft.visibility !== 'public' && <><option value="card">Invitation photo</option><option value="backdrop">Backdrop image</option></>}
        </select></label>
      </>;
      case 'appearance': return <>
        <fieldset className={styles.appearanceChoices}>
          <legend>Page layout</legend>
          <p>Choose how the cover and sections are arranged.</p>
          <div className={styles.layoutChoices}>
            {EVENT_PAGE_LAYOUT_OPTIONS.map(option => <label className={styles.layoutOption} key={option.value}>
              <input type="radio" name="event-page-layout" value={option.value} checked={(draft.layout ?? 'editorial') === option.value}
                onChange={() => change({ layout: option.value })} />
              <span className={`${styles.layoutSample} ${styles[`layout_${option.value}`]}`} aria-hidden="true">
                <i /><i /><i />
              </span>
              <strong>{option.label}</strong><small>{option.description}</small>
            </label>)}
          </div>
        </fieldset>
        <fieldset className={styles.appearanceChoices}>
          <legend>Heading style</legend>
          <p>Preview each heading and its suggested body pairing.</p>
          <div className={styles.fontChoices}>
            {EVENT_PAGE_FONT_OPTIONS.map(option => <label className={styles.fontOption} key={option.value}
              style={eventPageFontStyle(option.value, event.headingFont)}>
              <input type="radio" name="event-page-font" value={option.value} checked={(draft.font ?? 'inherit') === option.value}
                onChange={() => change({ font: option.value })} />
              <span><strong>{option.label}</strong><small>{option.description}</small>
                <span className={styles.fontSample} aria-hidden="true">Aa · Celebration</span></span>
            </label>)}
          </div>
        </fieldset>
        <fieldset className={styles.appearanceChoices}>
          <legend>Body font</legend>
          <label>Text style<select value={draft.bodyFont ?? 'auto'} onChange={e => change({ bodyFont: e.target.value as EventPageConfig['bodyFont'] })}>
            {EVENT_PAGE_BODY_FONT_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select></label>
          <p className={styles.bodyFontSample} style={eventPageFontStyle(draft.font, event.headingFont, draft.bodyFont)}>
            Join us for an evening of celebration.
          </p>
        </fieldset>
      </>;
      case 'background': return <fieldset className={styles.themes}>
        <legend>Page background</legend>
        <p>Choose a theme or make your own. Your cover artwork stays the same.</p>
        <div className={styles.themeGroups} aria-label="Theme collections">
          {(Object.keys(EVENT_THEME_GROUPS) as EventThemeGroup[]).map(group => <button type="button" key={group}
            aria-pressed={themeGroup === group} onClick={() => setThemeGroup(group)}>{group}</button>)}
        </div>
        <p>Selected · {themeLabel(draft.background ?? 'default')}</p>
        <div className={styles.themeGrid}>
          {EVENT_THEME_GROUPS[themeGroup].map(theme => <label className={styles.themeOption} key={theme} style={eventPageThemeStyle(theme, custom)}>
            <input type="radio" name="event-page-background" value={theme} checked={(draft.background ?? 'default') === theme}
              onChange={() => change({ background: theme, ...(theme === 'custom' ? { customBackground: custom } : {}) })} />
            <span className={styles.swatch} aria-hidden="true"><span><i /><i /><i /></span></span>
            <span>{themeLabel(theme)}</span>
          </label>)}
        </div>
        {draft.background === 'custom' && <div className={styles.customBackground}>
          <label>Background color
            <span className={styles.colorFields}>
              <input type="color" value={custom.color} aria-label="Choose background color" onChange={e => {
                setHexInput(e.target.value); change({ customBackground: { ...custom, color: e.target.value } });
              }} />
              <input type="text" value={hexInput} maxLength={7} aria-label="Hex background color" onChange={e => {
                const value = e.target.value; setHexInput(value);
                if (/^#[0-9a-f]{6}$/i.test(value)) change({ customBackground: { ...custom, color: value } });
              }} onBlur={() => setHexInput(custom.color)} />
            </span>
          </label>
          <label>Background image (optional)
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={uploading}
              onChange={e => { const file = e.target.files?.[0]; if (file) void uploadBackground(file); e.target.value = ''; }} />
          </label>
          {uploading && <p role="status">Uploading image…</p>}
          {custom.image && <>
            <label>Image placement<select value={custom.fit} onChange={e =>
              change({ customBackground: { ...custom, fit: e.target.value as 'cover' | 'repeat' } })}>
              <option value="cover">Fill background</option><option value="repeat">Repeat as a pattern</option>
            </select></label>
            <div className={styles.imageSample} aria-hidden="true">
              {custom.fit === 'cover'
                ? <img src={custom.image} alt="" style={{ objectPosition: `${imageControls.x}% ${imageControls.y}%` }} />
                : <div className={styles.repeatSample} style={{ backgroundImage: `url(${JSON.stringify(custom.image)})` }} />}
              <span style={{ backgroundColor: custom.color, opacity: imageControls.tint / 100 }} />
            </div>
            {custom.fit === 'cover' && <>
              <label className={styles.rangeLabel}>
                <span>Horizontal position <span aria-hidden="true">{imageControls.x}%</span></span>
                <input type="range" min="0" max="100" value={imageControls.x} onChange={e =>
                  change({ customBackground: { ...custom, positionX: Number(e.target.value) } })} />
              </label>
              <label className={styles.rangeLabel}>
                <span>Vertical position <span aria-hidden="true">{imageControls.y}%</span></span>
                <input type="range" min="0" max="100" value={imageControls.y} onChange={e =>
                  change({ customBackground: { ...custom, positionY: Number(e.target.value) } })} />
              </label>
            </>}
            <label className={styles.rangeLabel}>
              <span>Color tint <span aria-hidden="true">{imageControls.tint}%</span></span>
              <input type="range" min="0" max="100" value={imageControls.tint} onChange={e =>
                change({ customBackground: { ...custom, tint: Number(e.target.value) } })} />
            </label>
            <button type="button" onClick={() => change({ customBackground: {
              ...custom, positionX: 50, positionY: 50, tint: DEFAULT_BACKGROUND_TINT,
            } })}>Reset positioning and tint</button>
            <button type="button" onClick={() => change({ customBackground: { color: custom.color, fit: custom.fit } })}>Remove image</button>
          </>}
          <p>Adjust the crop and color tint to suit your image. Content panels remain solid for readability.</p>
        </div>}
      </fieldset>;
      case 'schedule': return <>
        <p>Use the schedule for a simple timeline. Add Sessions for activities with their own dates and locations.</p>
        {draft.schedule.map((item, i) => <fieldset key={item.id}><legend>Item {i + 1}</legend>
          {(['time', 'title', 'detail'] as const).map(key => <label key={key}>{key === 'time' ? 'Time' : key === 'title' ? 'Title' : 'Details'}
            <input {...fieldProps(`schedule-${i}-${key}`)} maxLength={key === 'detail' ? 500 : key === 'time' ? 80 : 100} value={item[key]} onChange={e => change({ schedule: draft.schedule.map(x => x.id === item.id ? { ...x, [key]: e.target.value } : x) })} />{fieldError(`schedule-${i}-${key}`)}
          </label>)}
          <button type="button" onClick={() => change({ schedule: draft.schedule.filter(x => x.id !== item.id) })}>Remove item</button>
        </fieldset>)}
        <button type="button" disabled={draft.schedule.length >= 30} onClick={() => change({ schedule: [...draft.schedule, { id: eventPageItemId(), time: '', title: '', detail: '' }] })}>Add schedule item</button>
      </>;
      case 'location': return <>
        <p>Venue and address come from the invitation.</p>
        <label>Arrival notes<textarea maxLength={1000} value={draft.locationNotes} onChange={e => change({ locationNotes: e.target.value })} /></label>
      </>;
      case 'sessions':
      case 'venue':
      case 'recap': return <EventPageExperienceEditor section={selected} config={draft} update={updateExtras} timeZone={event.timeZone}
        hasEventEnd={Boolean(event.endsAt && Number.isFinite(Date.parse(event.endsAt)) &&
          (!event.startsAt || Date.parse(event.endsAt) > Date.parse(event.startsAt)))} />;
      case 'details': return <>
        <p>Share practical information guests may need before arriving.</p>
        <button type="button" onClick={() => change({ details: {
          ...details,
          parking: details.parking || invitationDetails.parking,
          accessibility: details.accessibility || invitationDetails.accessibility,
        } })}>Fill empty fields from invitation</button>
        {([
          ['parking', 'Parking'], ['accessibility', 'Accessibility'],
        ] as const).map(([key, label]) => <label key={key}>{label}
          <textarea maxLength={500} value={details[key]}
            onChange={e => change({ details: { ...details, [key]: e.target.value } })} />
        </label>)}
      </>;
      case 'registry':
      case 'dressCode':
      case 'travel':
      case 'gallery': return <EventPageExtrasEditor section={selected} config={draft} update={updateExtras}
        uploading={uploading} setUploading={setUploading} suggestedDressCode={invitationDetails.dressCode}
        invitationGift={invitationGift} issue={issue} />;
      case 'links': return <>
        {(draft.links ?? []).map((link, i) => <fieldset key={link.id}><legend>Link {i + 1}</legend>
          <label>Label<input {...fieldProps(`links-${i}-label`)} maxLength={100} value={link.label} onChange={e => change({ links: (draft.links ?? []).map(x => x.id === link.id ? { ...x, label: e.target.value } : x) })} />{fieldError(`links-${i}-label`)}</label>
          <label>URL<input {...fieldProps(`links-${i}-url`)} type="url" maxLength={2048} placeholder="https://" value={link.url}
            onChange={e => change({ links: (draft.links ?? []).map(x => x.id === link.id ? { ...x, url: e.target.value } : x) })} />{fieldError(`links-${i}-url`)}</label>
          <button type="button" onClick={() => change({ links: (draft.links ?? []).filter(x => x.id !== link.id) })}>Remove link</button>
        </fieldset>)}
        <button type="button" disabled={(draft.links?.length ?? 0) >= 12}
          onClick={() => change({ links: [...(draft.links ?? []), { id: eventPageItemId(), label: '', url: '' }] })}>Add link</button>
      </>;
      case 'faqs': return <>
        {draft.faqs.map((item, i) => <fieldset key={item.id}><legend>Question {i + 1}</legend>
          <label>Question<input {...fieldProps(`faq-${i}-question`)} maxLength={200} value={item.question} onChange={e => change({ faqs: draft.faqs.map(x => x.id === item.id ? { ...x, question: e.target.value } : x) })} />{fieldError(`faq-${i}-question`)}</label>
          <label>Answer<textarea {...fieldProps(`faq-${i}-answer`)} maxLength={1000} value={item.answer} onChange={e => change({ faqs: draft.faqs.map(x => x.id === item.id ? { ...x, answer: e.target.value } : x) })} />{fieldError(`faq-${i}-answer`)}</label>
          <button type="button" onClick={() => change({ faqs: draft.faqs.filter(x => x.id !== item.id) })}>Remove FAQ</button>
        </fieldset>)}
        <button type="button" disabled={draft.faqs.length >= 30} onClick={() => change({ faqs: [...draft.faqs, { id: eventPageItemId(), question: '', answer: '' }] })}>Add FAQ</button>
      </>;
      case 'updates': return <p>Updates are managed from the invitation’s Manage page. Turn this section on to show them here.</p>;
      case 'discussion': return <GuestDiscussion invitationId={id} configure />;
    }
  }
  function renderEditor(key: Selection) {
    if (selected !== key) return null;
    const label = key === 'overview' ? 'Page details' : key === 'appearance' ? 'Layout & typography' : key === 'presets' ? 'Quick start' : key === 'visibility' ? 'Page visibility'
      : key === 'background' ? 'Background themes' : key === 'discussion' ? 'Discussion' : SECTION_LABELS[key];
    const isSection = sections.includes(key as EventPageSection);
    return <section className={styles.sectionEditor} id={`event-editor-${key}`}>
      <h3 ref={sectionHeading} tabIndex={-1}>{label}</h3>
      {issue?.section === key && !issue.field && <p role="alert" className={styles.error}>{issue.message}</p>}
      {isSection && hidden.has(key as EventPageSection) && <p>This section is excluded from the page. Enable it in Sections to show it to guests.</p>}
      {sectionFields()}
      {isSection && draft.visibility === 'public' && <label>Who can see this section?
        <select value={draft.sectionAudience?.[key as EventPageSection] ?? 'all'} onChange={e => change({
          sectionAudience: { ...draft.sectionAudience, [key as EventPageSection]: e.target.value as 'all' | 'invited' },
        })}>
          <option value="all">Everyone with page access</option>
          <option value="invited">Invited guests only</option>
        </select>
        <span className={styles.hint}>Invited-only sections require a personal guest link.</span>
      </label>}
    </section>;
  }
  function selectButton(key: Selection, label: string) {
    return <div className={styles.navItem}>
      <button type="button" className={`${styles.navButton} ${selected === key ? styles.selected : ''}`}
        aria-expanded={selected === key} aria-controls={selected === key ? `event-editor-${key}` : undefined}
        onClick={() => edit(key)}>{label}</button>
      {renderEditor(key)}
    </div>;
  }
  function reviewItem(id: string) {
    const problem = id === 'valid' ? getEventPageIssue(draft) : null;
    const target: Selection = problem?.section ?? (id === 'visibility' ? 'visibility'
      : id === 'location' ? (draft.visibility === 'public' ? 'visibility' : 'location')
      : id === 'sections' ? 'schedule' : 'overview');
    if (problem) setIssue(problem);
    edit(target);
  }
  const saveStatusText = {
    saved: 'Draft saved', pending: 'Changes waiting to save', saving: 'Saving…',
    incomplete: 'Draft has incomplete fields', error: 'Save failed', conflict: 'Draft changed elsewhere',
  }[autoSaveStatus];
  return <div className={styles.editor}>
    <div className={styles.toolbar}>
      <div className={styles.statusLine}>
        <span className={styles.saveStatus} role="status">{page.published ? 'Live page · ' : ''}{saveStatusText}</span>
      </div>
      <div className={`${styles.actions} ${styles.toolbarActions}`}>
        <button type="button" className={styles.mobileSwitch} onClick={switchMobileView}>{mobileView === 'edit' ? 'Preview' : 'Back to editing'}</button>
        <button type="button" className={styles.iconButton} aria-label="Undo" title="Undo" disabled={!canUndo} onClick={() => { undo(); setIssue(null); setMessage(''); }}><HistoryIcon /></button>
        <button type="button" className={styles.iconButton} aria-label="Redo" title="Redo" disabled={!canRedo} onClick={() => { redo(); setIssue(null); setMessage(''); }}><HistoryIcon redo /></button>
        {owner && <button type="button" className={`${styles.primary} ${styles.desktopPublish}`} disabled={busy || uploading} onClick={() => setChecklistOpen(true)}>{page.published ? 'Review update' : 'Review & publish'}</button>}
      </div>
      {message && <p role="status" className={styles.toolbarNotice}>{message}</p>}
      {error && <p role="alert" className={`${styles.toolbarNotice} ${styles.error}`}>{error}</p>}
      {issue && <p className={`${styles.toolbarNotice} ${styles.error}`}>Check {issue.section === 'overview' ? 'Page details' : issue.section === 'background' ? 'Background themes' : issue.section === 'visibility' ? 'Page visibility' : SECTION_LABELS[issue.section]} before saving.</p>}
      {autoSaveStatus === 'conflict' && <p className={`${styles.toolbarNotice} ${styles.error}`}>Another session saved this page. Copy your unsaved changes before reloading.</p>}
      {autoSaveStatus === 'error' && <button type="button" disabled={busy} onClick={() => void save('save')}>Retry save</button>}
    </div>
    {checklistOpen && <div ref={checklistRef} className={styles.checklist} tabIndex={-1} aria-label="Publish checklist">
      <div className={styles.checklistHeader}><h2>Publish checklist</h2><button type="button" onClick={() => setChecklistOpen(false)}>Close</button></div>
      <p>Review what guests will see before publishing.</p>
      <ul>{readiness.map(item => <li key={item.id}>
        <div><strong>{item.label}</strong><span className={styles.checkStatus}>{item.status === 'ready' ? 'Ready' : item.status === 'required' ? 'Required' : 'Suggested'}</span>
          <p>{item.detail}</p></div>
        {item.status !== 'ready' && <button type="button" onClick={() => reviewItem(item.id)}>Review</button>}
      </li>)}</ul>
      <div className={styles.actions}>
        <button type="button" onClick={() => setGuestPreview(true)}>Guest view</button>
        <button type="button" className={styles.primary} disabled={busy || uploading || readiness.some(item => item.status === 'required')}
          onClick={() => void save('publish')}>{page.published ? 'Update live page' : 'Publish page'}</button>
      </div>
    </div>}
    {guestPreview && <EventPageGuestPreview config={draft} event={event} onClose={() => setGuestPreview(false)} />}
    <div className={styles.columns}>
      <aside className={`${styles.sidebar} ${mobileView === 'preview' ? styles.hideMobile : ''}`}>
        <h2>Page setup</h2>
        <h3 className={styles.groupHeading}>Details</h3>
        <div className={styles.navList}>
          {selectButton('overview', 'Page details')}
        </div>
        <h3 className={styles.groupHeading}>Appearance</h3>
        <div className={styles.navList}>
          {selectButton('presets', 'Quick start styles')}
          {selectButton('appearance', 'Layout & typography')}
          {selectButton('background', 'Background themes')}
        </div>
        <h3 className={styles.groupHeading}>Visibility</h3>
        <div className={styles.navList}>
          {selectButton('visibility', `Page visibility · ${draft.visibility === 'public' ? 'Public' : 'Private'}`)}
        </div>
        <h2><button type="button" className={styles.disclosure} aria-expanded={sectionsOpen} aria-controls="event-page-sections"
          onClick={() => setSectionsOpen(value => !value)}>Sections <span aria-hidden="true">{sectionsOpen ? '−' : '+'}</span></button></h2>
        <div id="event-page-sections" hidden={!sectionsOpen}>
        <p className={styles.hint}>Include sections and arrange them in guest page order. Empty sections stay hidden from guests.</p>
        <div className={styles.rows}>
          {!showGroups && <h3 className={styles.groupHeading}>Custom page order</h3>}
          {sections.map((key, index) => <Fragment key={key}>
            {showGroups && (index === 0 || SECTION_GROUPS[sections[index - 1]] !== SECTION_GROUPS[key]) && <h3 className={styles.groupHeading}>{SECTION_GROUPS[key]}</h3>}
            <div className={styles.sectionItem}>
              <div className={styles.row}>
                <label><input type="checkbox" checked={!hidden.has(key)} onChange={e => toggleSection(key, e.target.checked)} />{SECTION_LABELS[key]}</label>
                <div className={styles.rowActions}>
                  <button type="button" aria-label={`Edit ${SECTION_LABELS[key]}`} className={selected === key ? styles.selected : ''}
                    aria-expanded={selected === key} aria-controls={selected === key ? `event-editor-${key}` : undefined} onClick={() => edit(key)}>Edit</button>
                  <button type="button" aria-label={`Move ${SECTION_LABELS[key]} up`} disabled={index === 0} onClick={() => moveSection(key, -1)}><GatherlyIcon name="up" size={16} /></button>
                  <button type="button" aria-label={`Move ${SECTION_LABELS[key]} down`} disabled={index === sections.length - 1} onClick={() => moveSection(key, 1)}><GatherlyIcon name="down" size={16} /></button>
                </div>
              </div>
              {renderEditor(key)}
            </div>
          </Fragment>)}
        </div>
        </div>
        <h2>Guest access</h2>
        {page.published && <div className={styles.publishedActions}>
          <a href={`/event-page/${encodeURIComponent(id)}`} target="_blank" rel="noopener noreferrer">View live <GatherlyIcon name="external" size={16} /></a>
          <EventPageShare id={id} privateEvent={page.published.visibility !== 'public'} onGuestList={openNativeGuests} />
        </div>}
        <div id="discussion">{selectButton('discussion', 'Discussion settings')}</div>
        {owner && page.published && <div className={styles.sectionEditor}>
          <p>Unpublishing removes guest access. Your draft is kept.</p>
          <button type="button" disabled={busy || dirty} onClick={() => void save('unpublish')}>Unpublish page</button>
          {dirty && <p>Save your draft before unpublishing.</p>}
        </div>}
      </aside>
      <section ref={previewRef} className={`${styles.preview} ${mobileView === 'edit' ? styles.hidePreviewMobile : ''}`} aria-label="Live guest preview">
        <div className={styles.previewBar}>
          <span>Live guest preview</span>
          <div className={styles.actions}>
            <button type="button" onClick={() => setGuestPreview(true)}>Guest view</button>
            {draft.visibility === 'public' && (['public', 'invited'] as const).map(audience => <button key={audience} type="button"
              aria-pressed={previewAudience === audience} className={previewAudience === audience ? styles.selected : ''}
              onClick={() => setPreviewAudience(audience)}>{audience === 'public' ? 'Public' : 'Invited'}</button>)}
            {(['wide', 'phone'] as const).map(mode => <button key={mode} type="button" aria-pressed={width === mode}
              className={width === mode ? styles.selected : ''} onClick={() => setWidth(mode)}>{mode === 'wide' ? 'Wide' : 'Phone'}</button>)}
          </div>
        </div>
        <div className={width === 'phone' ? styles.phone : styles.canvas}>
          <EventPageView config={draft.visibility === 'public' && previewAudience === 'public' ? publicEventPageConfig(draft) : draft} event={draft.visibility === 'public' ? {
            ...event, location: draft.hiddenSections?.includes('location') ||
              (previewAudience === 'public' && draft.sectionAudience?.location === 'invited') ? '' : draft.publicArea ?? '',
            address: '', host: draft.publicHost ?? '',
            cardImage: null, backdropImage: null,
          } : event} preview onEditSection={editFromPreview} />
        </div>
      </section>
    </div>
    {owner && !checklistOpen && <div className={styles.mobilePublishBar}>
      <button type="button" className={styles.primary} disabled={busy || uploading} onClick={() => setChecklistOpen(true)}>
        {page.published ? 'Review update' : 'Review & publish'}
      </button>
    </div>}
    {owner && page.published && <details className={styles.requestManager}>
      <summary>Review RSVP requests</summary>
        <EventPageRequestManager id={id} onGuestList={openNativeGuests} />
    </details>}
  </div>;
}
