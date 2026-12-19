'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import GatherlyIcon from '@/components/GatherlyIcon';
import { publishUnreadCount, type HostNotice } from './notification-events';
import styles from './FloatingHostNotification.module.css';
import { openNotificationPopover } from './notification-popover-events';

const labels = { yes: 'is going', no: 'is not going', maybe: 'might go' };
const DISPLAY_MS = 8000;
const EXIT_MS = 170;

export default function FloatingHostNotification() {
  const pathname = usePathname();
  const path = useRef(pathname);
  const [alert, setAlert] = useState<HostNotice[] | null>(null);
  const [closing, setClosing] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { path.current = pathname; }, [pathname]);

  // Mark a tapped alert after the destination loads. Full navigation preserves
  // the browser's unsaved-work warning in editors.
  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get('notice');
    if (!url.pathname.startsWith('/app/i/') || !id || !/^notice_[0-9a-f-]{36}$/.test(id)) return;
    void fetch('/api/mobile/notifications', {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }),
    }).then(response => {
      if (!response.ok) return;
      const unchanged = window.location.href === url.href;
      url.searchParams.delete('notice');
      if (unchanged) window.history.replaceState(window.history.state, '', url);
      window.dispatchEvent(new Event('gatherly-notifications-changed'));
    }).catch(() => undefined);
  }, []);

  const dismiss = useCallback(() => {
    setClosing(true);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    closeTimer.current = setTimeout(() => {
      setAlert(null); setClosing(false); setHovered(false); setFocused(false);
      closeTimer.current = null;
    }, reduced ? 0 : EXIT_MS);
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let pending = false;
    let seen: Set<string> | null = null;
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      if (inFlight) { pending = true; return; }
      inFlight = true;
      try {
        const response = await fetch('/api/mobile/notifications', { cache: 'no-store' });
        if (!active) return;
        if (response.status === 401) { seen = null; publishUnreadCount(0); setAlert(null); return; }
        if (!response.ok) return;
        const data = await response.json() as { notifications: HostNotice[]; unreadCount: number };
        if (!active) return;
        const items = Array.isArray(data.notifications) ? data.notifications : [];
        publishUnreadCount(data.unreadCount ?? 0);
        // The first successful refresh establishes a baseline without replaying history.
        const fresh = seen ? items.filter(item => !item.readAt && !seen!.has(item.id)) : [];
        if (fresh.length && !path.current.startsWith('/app/notifications')) {
          if (closeTimer.current) clearTimeout(closeTimer.current);
          closeTimer.current = null;
          setClosing(false);
          setAlert(fresh);
        }
        seen = new Set(items.map(item => item.id));
      } catch { /* The next refresh will retry when the connection returns. */ }
      finally {
        inFlight = false;
        if (active && pending) { pending = false; void refresh(); }
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('gatherly-notifications-changed', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('gatherly-notifications-changed', refresh);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!alert || closing || hovered || focused) return;
    const timer = setTimeout(dismiss, DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [alert, closing, hovered, focused, dismiss]);

  if (!alert) return null;
  const first = alert[0];
  const title = alert.length > 1 ? `${alert.length} new guest responses` : `${first.guestName} ${labels[first.status]}`;
  const destination = alert.length === 1
    ? `/app/i/${encodeURIComponent(first.invitationId)}?notice=${encodeURIComponent(first.id)}`
    : '/app/notifications';
  return <aside className={styles.toast} data-closing={closing || undefined}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    onKeyDown={event => { if (event.key === 'Escape') dismiss(); }}>
    <span className={styles.srOnly} role="status" aria-live="polite">{title}</span>
    {alert.length > 1 ? <button className={styles.open} type="button"
      onClick={event => { openNotificationPopover(event.currentTarget); dismiss(); }}>
      <span className={styles.icon}><GatherlyIcon name="bell" size={21} /></span>
      <span className={styles.copy}><strong>{title}</strong><span>View notifications</span></span>
    </button> : <a className={styles.open} href={destination}>
      <span className={styles.icon}><GatherlyIcon name="bell" size={21} /></span>
      <span className={styles.copy}><strong>{title}</strong>
        <span>{alert.length > 1 ? 'Open notifications' : first.invitationTitle}</span></span>
    </a>}
    <button className={styles.dismiss} type="button" aria-label="Dismiss notification" onClick={dismiss}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </aside>;
}
