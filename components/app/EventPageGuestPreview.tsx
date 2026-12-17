'use client';

import { useEffect, useId, useRef, useState } from 'react';
import EventPageView, { type EventPageContext } from '@/components/EventPageView';
import { eventPageThemeStyle } from '@/lib/event-page-themes';
import type { EventPageConfig } from '@/lib/event-page';
import { publicEventPageConfig } from '@/lib/event-page-access';
import styles from './EventPageGuestPreview.module.css';

/** A local preview of the published snapshot. It never creates a link or changes access. */
export default function EventPageGuestPreview({ config, event, onClose }: {
  config: EventPageConfig; event: EventPageContext; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [audience, setAudience] = useState<'invited' | 'public'>(config.visibility === 'public' ? 'public' : 'invited');
  const [width, setWidth] = useState<'wide' | 'phone'>('wide');

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  // Published public pages expose only the public host and area, even to invited guests.
  const publicPage = config.visibility === 'public';
  const visitorLocked = audience === 'public' && !publicPage;
  const locationHidden = config.hiddenSections?.includes('location') ||
    (audience === 'public' && config.sectionAudience?.location === 'invited');
  const context: EventPageContext = publicPage ? {
    ...event, location: locationHidden ? '' : config.publicArea ?? '', address: '', host: config.publicHost ?? '',
    cardImage: null, backdropImage: null,
  } : event;
  const visitorConfig = publicPage && audience === 'public' ? publicEventPageConfig(config) : config;
  const safeConfig = publicPage && (visitorConfig.cover === 'card' || visitorConfig.cover === 'backdrop')
    ? { ...visitorConfig, cover: 'theme' as const } : visitorConfig;
  const requestForm = audience === 'public' && publicPage && config.allowRequests
    ? <p>Guests can request an invitation here. Requests are disabled in this preview.</p> : undefined;

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId}
    onCancel={e => { e.preventDefault(); onClose(); }}>
    <div className={styles.header}>
      <div><h2 id={titleId}>Guest view</h2><p>Preview only. Links and requests are disabled.</p></div>
      <button type="button" onClick={onClose} aria-label="Close guest view">Close</button>
    </div>
    <div className={styles.controls}>
      <div className={styles.group} aria-label="Preview audience">
        <button type="button" aria-pressed={audience === 'invited'} onClick={() => setAudience('invited')}>Invited guest</button>
        <button type="button" aria-pressed={audience === 'public'} onClick={() => setAudience('public')}>Public visitor</button>
      </div>
      <div className={styles.group} aria-label="Preview size">
        <button type="button" aria-pressed={width === 'wide'} onClick={() => setWidth('wide')}>Wide</button>
        <button type="button" aria-pressed={width === 'phone'} onClick={() => setWidth('phone')}>Phone</button>
      </div>
    </div>
    <div className={styles.scroll}>
      {visitorLocked ? <div className={styles.locked} role="status">
        <strong>This page is private</strong>
        <p>Public visitors cannot open it. Switch to Invited guest to see the page.</p>
      </div> : <div className={`${styles.surface} ${width === 'phone' ? styles.phone : ''}`}
        style={eventPageThemeStyle(config.background, config.customBackground)}>
        <EventPageView config={safeConfig} event={context} disableLinks
          invitationHref={audience === 'invited' ? '#guest-preview-action' : undefined}
          requestForm={requestForm} />
      </div>}
    </div>
  </dialog>;
}
