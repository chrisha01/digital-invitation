'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { eventPageSections, type EventPageConfig, type EventPageSection } from '@/lib/event-page';
import { eventCalendarLinks, eventInstant, formatEventTime } from '@/lib/event-page-calendar';
import { eventPageThemeStyle } from '@/lib/event-page-themes';
import { eventPageFontStyle, isScriptEventHeading } from '@/lib/event-page-appearance';
import type { EventUpdate } from '@/lib/types';
import EventGardenArtwork from './EventGardenArtwork';
import EventVenueMap from './EventVenueMap';
import { GiftLinkList } from './GiftLinkCard';
import ModerationActions, { type ModerationContext } from './ModerationActions';
import styles from './EventPageView.module.css';

export type EventPageContext = {
  date: string; location: string; address: string; host: string;
  startsAt?: string; endsAt?: string; timeZone?: string;
  accent: string; headingFont: string; cardImage: string | null; backdropImage: string | null;
  updates: EventUpdate[];
};

export const SECTION_LABELS: Record<EventPageSection, string> = {
  schedule: 'Schedule', location: 'Location', details: 'Guest information', links: 'Useful links', faqs: 'FAQs', updates: 'Host updates',
  registry: 'Gift registry', dressCode: 'Dress code', travel: 'Travel', gallery: 'Gallery',
  sessions: 'Event sessions', venue: 'Venue guide', recap: 'Event recap',
};

const EMPTY_SECTION_HINTS: Record<EventPageSection, string> = {
  schedule: 'Add a timeline item to show guests what happens when.',
  location: 'Add a venue or arrival notes to show location details.',
  details: 'Add parking or accessibility information.',
  links: 'Add a link for guests to open.',
  faqs: 'Add a question and answer.',
  updates: 'Add a host update from the invitation’s Manage page.',
  registry: 'Add gift preferences or a registry link.',
  dressCode: 'Add dress-code guidance or a color palette.',
  travel: 'Add travel notes or an accommodation link.',
  gallery: 'Upload a photo to start the gallery.',
  sessions: 'Add dated sessions for a multi-part event.',
  venue: 'Add directions and arrival information.',
  recap: 'Prepare a thank-you for after the event.',
};

function useEventClock(enabled: boolean) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return now;
}

function countdown(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), rest = minutes % 60;
  return [days ? `${days}d` : '', hours ? `${hours}h` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ');
}

function FactIcon({ kind }: { kind: 'date' | 'place' }) {
  return <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
    {kind === 'date' ? <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18" /></>
      : <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2" /></>}
  </svg>;
}

function ActionIcon({ kind }: { kind: 'calendar' | 'external' | 'chevron' }) {
  return <svg className={styles.actionIcon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {kind === 'calendar' ? <><rect x="3.5" y="5" width="17" height="16" rx="2.5" />
      <path d="M8 3v4m8-4v4M3.5 10h17" /></>
      : kind === 'external' ? <><path d="M13 5h6v6M19 5l-9 9" />
        <path d="M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" /></>
      : <path d="m7 10 5 5 5-5" />}
  </svg>;
}

function hasSafeLink(link: { label: string; url: string }) {
  if (!link.label.trim()) return false;
  try {
    const url = new URL(link.url);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

/** Shared by the live editor preview and the published guest page. */
export default function EventPageView({ config, event, invitationHref, discussion, requestForm, preview = false, backgroundImage, onEditSection, disableLinks = false, moderation }: {
  config: EventPageConfig; event: EventPageContext; invitationHref?: string;
  discussion?: ReactNode; requestForm?: ReactNode; preview?: boolean; backgroundImage?: string;
  onEditSection?: (section: EventPageSection) => void;
  disableLinks?: boolean;
  moderation?: ModerationContext;
}) {
  const image = config.cover === 'card' ? event.cardImage : config.cover === 'backdrop' ? event.backdropImage : null;
  const maps = event.address || event.location
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([event.location, event.address].filter(Boolean).join(', '))}` : null;
  const hidden = new Set(config.hiddenSections ?? []);
  const start = eventInstant(event.startsAt), end = eventInstant(event.endsAt);
  const now = useEventClock(start !== null || end !== null);
  const ended = now !== null && end !== null && (start === null || end > start) && now >= end;
  const live = now !== null && start !== null && now >= start && !ended && end !== null && end > start;
  const calendar = eventCalendarLinks({
    title: config.title || 'Gatherly event', startsAt: event.startsAt, endsAt: event.endsAt,
    location: [event.location, event.address].filter(Boolean).join(', '),
  });
  if (!config.showUpdates) hidden.add('updates');
  const dress = config.dressCode ?? { text: hidden.has('details') ? '' : config.details?.dressCode ?? '', colors: [] };
  const travel = config.travel ?? { text: hidden.has('details') ? '' : config.details?.travel ?? '', links: [] };
  const schedule = config.schedule.filter(item => item.title.trim());
  const faqs = config.faqs.filter(item => item.question.trim() && item.answer.trim());
  const links = (config.links ?? []).filter(hasSafeLink);
  const registryLinks = (config.registry?.links ?? []).filter(hasSafeLink);
  const travelLinks = travel.links.filter(hasSafeLink);
  const sessions = (config.sessions ?? []).filter(item => item.title.trim()).slice().sort((a, b) =>
    (eventInstant(a.startsAt) ?? Infinity) - (eventInstant(b.startsAt) ?? Infinity));
  const venue = config.venue;
  const venueMaps = venue?.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.address)}` : null;
  const venueDirections = venue?.directionsUrl && hasSafeLink({ label: 'Directions', url: venue.directionsUrl })
    ? venue.directionsUrl : venueMaps;
  const available: Record<EventPageSection, boolean> = {
    schedule: schedule.length > 0, location: Boolean(event.location || event.address || config.locationNotes),
    details: Boolean(config.details?.parking || config.details?.accessibility), links: links.length > 0,
    faqs: faqs.length > 0, updates: config.showUpdates && event.updates.length > 0,
    registry: Boolean(config.registry?.note || registryLinks.length),
    dressCode: Boolean(dress.text || dress.colors.length), travel: Boolean(travel.text || travelLinks.length),
    gallery: Boolean(config.gallery?.length),
    sessions: sessions.length > 0,
    venue: Boolean(venue && Object.values(venue).some(value => value.trim())),
    recap: Boolean(config.recap?.enabled && (preview || ended)),
  };
  const sections = eventPageSections(config).filter(key => !hidden.has(key) && (preview || available[key]));
  function content(key: EventPageSection) {
    switch (key) {
      case 'schedule': return <ol className={styles.schedule}>{schedule.map(item => <li key={item.id}>
        <span>{item.time}</span><div><strong>{item.title}</strong>{item.detail && <p>{item.detail}</p>}</div>
      </li>)}</ol>;
      case 'sessions': return <ol className={styles.schedule}>{sessions.map(item => {
        const sessionStart = eventInstant(item.startsAt), sessionEnd = eventInstant(item.endsAt);
        const current = now !== null && sessionStart !== null && sessionEnd !== null && now >= sessionStart && now < sessionEnd;
        const next = now !== null && sessionStart !== null && sessionStart > now &&
          sessions.find(s => (eventInstant(s.startsAt) ?? -Infinity) > now)?.id === item.id;
        return <li key={item.id}><span>{formatEventTime(item.startsAt, event.timeZone)}</span>
          <div><strong>{item.title}</strong>{(current || next) && <span className={styles.phaseBadge}>{current ? 'Now' : 'Next'}</span>}
            {item.location && <p>{item.location}</p>}{item.description && <p>{item.description}</p>}</div></li>;
      })}</ol>;
      case 'venue': return <>
        {venue?.address && <p>{venue.address}</p>}
        <dl className={styles.details}>{([
          ['Arrival', venue?.arrival], ['Parking', venue?.parking], ['Accessibility', venue?.accessibility],
        ] as const).filter(([, value]) => Boolean(value)).map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {venueDirections && <a href={disableLinks ? undefined : venueDirections} target={disableLinks ? undefined : '_blank'} rel="noopener noreferrer">Open directions <ActionIcon kind="external" /></a>}
        {venue?.address && <EventVenueMap address={venue.address} disabled={disableLinks} />}
      </>;
      case 'recap': return <>
        {config.recap?.title && <strong>{config.recap.title}</strong>}
        {config.recap?.message && <p>{config.recap.message}</p>}
        {!hidden.has('gallery') && Boolean(config.gallery?.length) &&
          <a href={disableLinks ? undefined : '#event-section-gallery'}>View event photos</a>}
      </>;
      case 'location': return <>
        {event.location && <strong>{event.location}</strong>}{event.address && <p>{event.address}</p>}
        {config.locationNotes && <p>{config.locationNotes}</p>}
        {maps && <a href={disableLinks ? undefined : maps} target={disableLinks ? undefined : '_blank'} rel="noopener noreferrer">Get directions <ActionIcon kind="external" /></a>}
      </>;
      case 'details': return <dl className={styles.details}>
        {([
          ['Parking', config.details?.parking], ['Accessibility', config.details?.accessibility],
        ] as const).filter(([, value]) => Boolean(value)).map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>;
      case 'links': return <ul className={styles.links}>{links.map(link =>
        <li key={link.id}><a href={disableLinks ? undefined : link.url} target={disableLinks ? undefined : '_blank'} rel="noopener noreferrer">{link.label} <ActionIcon kind="external" /></a></li>)}</ul>;
      case 'registry': return <>
        {config.registry?.note && <p>{config.registry.note}</p>}
        <GiftLinkList gifts={registryLinks.map(link => ({ ...link, title: link.title || link.label }))} preview={disableLinks} />
      </>;
      case 'dressCode': return <>
        {dress.text && <p>{dress.text}</p>}
        {dress.colors.length > 0 && <ul className={styles.palette} aria-label="Suggested colors">
          {dress.colors.map((color, i) => <li key={i}>
            <span style={{ backgroundColor: color }} aria-hidden="true" /><span>{color.toUpperCase()}</span>
          </li>)}
        </ul>}
      </>;
      case 'travel': return <>
        {travel.text && <p>{travel.text}</p>}
        <ul className={styles.links}>{travelLinks.map(link =>
          <li key={link.id}><a href={disableLinks ? undefined : link.url} target={disableLinks ? undefined : '_blank'} rel="noopener noreferrer">{link.label} <ActionIcon kind="external" /></a></li>)}</ul>
      </>;
      case 'gallery': return <div className={styles.gallery}>{config.gallery?.map(photo =>
        <figure key={photo.id}><img src={photo.image} alt={photo.caption || 'Event gallery photo'} loading="lazy" />
          {photo.caption && <figcaption>{photo.caption}</figcaption>}
            {moderation && (moderation.signedIn || moderation.access) && !preview && <ModerationActions {...moderation} targetType="photo" targetId={photo.id} />}
        </figure>)}</div>;
      case 'faqs': return faqs.map(item => <details key={item.id}><summary>{item.question}</summary><p>{item.answer}</p></details>);
      case 'updates': return event.updates.slice().reverse().map(update => <div className={styles.update} key={update.id}>
        <time dateTime={update.createdAt}>{update.createdAt.slice(0, 10)}</time><p>{update.message}</p>
      </div>);
    }
  }
  const themed = Boolean(config.background && config.background !== 'default');
  return <article data-script-heading={isScriptEventHeading(config.font, event.headingFont) || undefined} className={`${styles.page} ${styles[config.layout ?? 'editorial'] ?? ''} ${themed ? styles.themed : ''} ${config.background === 'custom' && config.customBackground?.image ? styles.customImage : ''} ${preview && themed ? styles.painted : ''}`}
    style={{ '--event-accent': event.accent, ...eventPageThemeStyle(config.background, config.customBackground, backgroundImage),
      ...eventPageFontStyle(config.font, event.headingFont, config.bodyFont) } as React.CSSProperties}>
    <div className={styles.brandBar}>
      <span className={styles.brand}><span className={styles.mark}>g</span> Gatherly</span>
      <span className={styles.eyebrow}>Event page</span>
    </div>
    <div className={styles.cover} aria-hidden="true">{config.cover === 'garden' ? <EventGardenArtwork /> : image && <img src={image} alt="" />}</div>
    <header className={styles.intro}>
      {event.host && <p className={styles.eyebrow}>Hosted by {event.host}</p>}
      <h1>{config.title || 'Your event'}</h1>
      {config.description && <p className={styles.description}>{config.description}</p>}
      <div className={styles.facts}>
        {event.date && <span><FactIcon kind="date" />{event.date}</span>}
        {event.location && <span><FactIcon kind="place" />{event.location}</span>}
      </div>
      {now !== null && start !== null && <p className={styles.phase}>
        <span className={styles.phaseBadge}>{ended ? 'Event ended' : live ? 'Happening now' : now < start ? 'Upcoming' : 'Started'}</span>
        {now < start && <span>Starts in {countdown(start - now)}</span>}
      </p>}
      {calendar && !ended && <details className={styles.calendar}>
        <summary><ActionIcon kind="calendar" /> Add to calendar <ActionIcon kind="chevron" /></summary>
        <div>
          <a href={disableLinks ? undefined : calendar.google} target={disableLinks ? undefined : '_blank'} rel="noopener noreferrer">Google Calendar <ActionIcon kind="external" /></a>
          <a href={disableLinks ? undefined : calendar.ics} download="gatherly-event.ics">Apple / Outlook (.ics)</a>
          {(end === null || (start !== null && end <= start)) && <small>Calendar entry uses a one-hour duration.</small>}
        </div>
      </details>}
      {invitationHref && <a className={styles.cta} href={disableLinks ? undefined : invitationHref} rel="noreferrer">Invitation &amp; RSVP</a>}
      {requestForm && <a className={styles.cta} href={disableLinks ? undefined : '#request-invitation'}>Request an invitation</a>}
      {preview && config.visibility !== 'public' && <span className={styles.cta}>Invitation &amp; RSVP</span>}
      {preview && config.visibility === 'public' && config.allowRequests && <span className={styles.cta}>Request an invitation</span>}
    </header>
    {requestForm && <div id="request-invitation" className={styles.requestForm}>{requestForm}</div>}
    <div className={styles.body}>
      <div className={styles.sections}>
        {sections.map(key => available[key] ? <section className={styles.section} id={`event-section-${key}`} key={key}>
          <h2>{SECTION_LABELS[key]}</h2>
          {content(key)}
        </section> : <section className={styles.emptySection} id={`event-section-${key}`} key={key}>
          <div className={styles.emptyCopy}>
            <div className={styles.emptyHeading}><h2>{SECTION_LABELS[key]}</h2><span className={styles.editorNote}>Editor only</span></div>
            <p>{EMPTY_SECTION_HINTS[key]}</p>
          </div>
          {onEditSection && <button type="button" aria-label={`Add content to ${SECTION_LABELS[key]}`}
            onClick={() => onEditSection(key)}>Add content</button>}
        </section>)}
        {discussion}
      </div>
      {sections.length > 0 && <aside className={styles.nav} aria-label="On this page">
        <p className={styles.eyebrow}>On this page</p>
        {sections.map(key => <a href={disableLinks ? undefined : `#event-section-${key}`} key={key}>{SECTION_LABELS[key]}</a>)}
      </aside>}
    </div>
  </article>;
}
