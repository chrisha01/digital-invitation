'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import GatherlyIcon from '@/components/GatherlyIcon';
import { type HostNotice } from './notification-events';
import { NOTIFICATION_POPOVER_STATE, OPEN_NOTIFICATIONS, type NotificationPopoverRequest } from './notification-popover-events';
import styles from './NotificationPopover.module.css';

const labels = { yes: 'is going', no: 'is not going', maybe: 'might go' };
type Position = { top?: number; bottom?: number; left: number; width: number; maxHeight: number; origin: string };

function place(rect: DOMRect): Position {
  const margin = 12, gap = 8;
  const width = Math.min(370, window.innerWidth - margin * 2);
  const below = window.innerHeight - rect.bottom - gap - margin;
  const above = rect.top - gap - margin;
  const flip = below < 260 && above > below;
  const maxHeight = Math.max(100, Math.min(440, flip ? above : below, window.innerHeight - margin * 2));
  const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
  return { width, left, maxHeight,
    ...(flip ? { bottom: Math.max(margin, window.innerHeight - rect.top + gap) }
      : { top: Math.max(margin, rect.bottom + gap) }),
    origin: flip ? 'bottom left' : 'top left' };
}

export default function NotificationPopover() {
  const pathname = usePathname();
  const previousPath = useRef(pathname);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const rect = useRef<DOMRect | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [items, setItems] = useState<HostNotice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = useCallback((restoreFocus = true) => {
    const previous = anchorRef.current;
    anchorRef.current = null;
    setAnchor(null); setPosition(null);
    window.dispatchEvent(new CustomEvent(NOTIFICATION_POPOVER_STATE, { detail: null }));
    if (restoreFocus && previous?.isConnected) {
      const fallback = previous.closest('details')?.querySelector<HTMLElement>('summary');
      (previous.getClientRects().length ? previous : fallback)?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      if (anchorRef.current) close(false);
    }
  }, [pathname, close]);

  useEffect(() => {
    const open = (event: Event) => {
      const next = (event as CustomEvent<NotificationPopoverRequest>).detail.anchor;
      if (anchorRef.current === next) { close(); return; }
      anchorRef.current = next;
      rect.current = next.getBoundingClientRect();
      setPosition(place(rect.current)); setAnchor(next);
      window.dispatchEvent(new CustomEvent(NOTIFICATION_POPOVER_STATE, { detail: { anchor: next } }));
    };
    window.addEventListener(OPEN_NOTIFICATIONS, open);
    return () => window.removeEventListener(OPEN_NOTIFICATIONS, open);
  }, [close]);

  useEffect(() => {
    if (!anchor) return;
    closeButton.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchorRef.current?.contains(target)) close(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
    };
    const focusOutside = (event: FocusEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchorRef.current?.contains(target)) close(false);
    };
    const reposition = () => {
      const current = anchorRef.current;
      const bounds = current?.isConnected && current.getClientRects().length
        ? current.getBoundingClientRect() : rect.current;
      if (bounds) setPosition(place(bounds));
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    document.addEventListener('focusin', focusOutside);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
      document.removeEventListener('focusin', focusOutside);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [anchor, close]);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/mobile/notifications', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json() as { notifications: HostNotice[] };
      setItems(data.notifications ?? []); setError('');
    } catch { setError('Could not load notifications. Please try again.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!anchor) return;
    setLoading(true);
    void load();
    const refresh = () => { void load(); };
    window.addEventListener('gatherly-notifications-changed', refresh);
    window.addEventListener('gatherly-notifications-updated', refresh);
    return () => {
      window.removeEventListener('gatherly-notifications-changed', refresh);
      window.removeEventListener('gatherly-notifications-updated', refresh);
    };
  }, [anchor, load]);

  async function markAll() {
    setBusy(true);
    try {
      const response = await fetch('/api/mobile/notifications', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error();
      await load();
      window.dispatchEvent(new Event('gatherly-notifications-changed'));
    } catch { setError('Could not mark notifications as read. Please try again.'); }
    finally { setBusy(false); }
  }

  if (!anchor || !position || typeof document === 'undefined') return null;
  return createPortal(<section ref={panel} data-notification-popover className={styles.panel} role="dialog" aria-label="Notifications"
    style={{ top: position.top, bottom: position.bottom, left: position.left, width: position.width, maxHeight: position.maxHeight,
      transformOrigin: position.origin }}>
    <header className={styles.header}>
      <h2>Notifications</h2>
      <button ref={closeButton} className={styles.close} type="button" aria-label="Close notifications" onClick={() => close()}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
    </header>
    {items.some(item => !item.readAt) && <button className={styles.mark} type="button" disabled={busy} onClick={markAll}>Mark all read</button>}
    <div className={styles.body}>
      {error && <p role="alert" className={styles.message}>{error} <button type="button" onClick={() => void load()}>Retry</button></p>}
      {loading ? <p role="status" className={styles.message}>Loading notifications…</p>
        : !error && !items.length ? <p className={styles.message}>No guest responses yet.</p>
        : <ul className={styles.list}>{items.map(item => <li key={item.id} data-unread={!item.readAt || undefined}>
          <a href={`/app/i/${encodeURIComponent(item.invitationId)}?notice=${encodeURIComponent(item.id)}`}>
            <span className={styles.icon}><GatherlyIcon name="bell" size={18} /></span>
            <span className={styles.copy}><strong>{item.guestName} {labels[item.status]}</strong>
              <span>{item.invitationTitle}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></span>
            {!item.readAt && <span className={styles.dot} aria-label="Unread" />}
          </a>
        </li>)}</ul>}
    </div>
  </section>, document.body);
}
