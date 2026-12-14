'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import BrandMark from '@/components/BrandMark';

const TABS = [
  {
    href: '/app',
    label: 'Invitations',
    icon: (
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
        <rect x="3.2" y="5.4" width="17.6" height="13.2" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M4.2 6.6 12 12.6l7.8-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    href: '/app/designs',
    label: 'Designs',
    icon: (
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
        <path d="M12 3.8 20.2 12 12 20.2 3.8 12z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      </svg>
    ),
  },
];

export default function AppTabs({ always = false, desktop = false }: { always?: boolean; desktop?: boolean }) {
  const pathname = usePathname();
  const moreMenu = useRef<HTMLDetailsElement>(null);
  const moreTrigger = useRef<HTMLElement>(null);
  const closingRef = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreClosing, setMoreClosing] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeMore = useCallback(() => {
    if (!moreMenu.current?.open || closingRef.current) return;
    closingRef.current = true;
    setMoreOpen(false);
    setMoreClosing(true);
    closeTimer.current = setTimeout(() => {
      if (moreMenu.current) moreMenu.current.open = false;
      closingRef.current = false;
      setMoreClosing(false);
      closeTimer.current = null;
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 360);
  }, []);

  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (moreMenu.current?.open && !moreMenu.current.contains(event.target as Node)) closeMore();
    };
    document.addEventListener('pointerdown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, [closeMore]);

  // Invitation tasks keep their own navigation. Missing pages can opt back in.
  if (!always && pathname.startsWith('/app/i/')) return null;

  const links = TABS.map((tab) => {
    const active = pathname === tab.href
      || (tab.href !== '/app' && pathname.startsWith(`${tab.href}/`))
      || (tab.href === '/app' && pathname.startsWith('/app/create'));
    return (
      <Link
        key={tab.href}
        href={tab.href}
        className={`m-tab${active ? ' is-active' : ''}`}
        aria-current={active ? 'page' : undefined}
      >
        {tab.icon}
        <span>{tab.label}</span>
      </Link>
    );
  });

  const more = (
    <details
      open={moreOpen || moreClosing}
      className={`m-more-menu${pathname.startsWith('/app/account') ? ' is-active' : ''}${moreClosing ? ' is-closing' : ''}`}
      ref={moreMenu}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.preventDefault();
        closeMore();
        moreTrigger.current?.focus({ preventScroll: true });
      }}
    >
      <summary className="m-tab" ref={moreTrigger} aria-haspopup="true" aria-expanded={moreOpen || moreClosing} onClick={(event) => {
        event.preventDefault();
        if (moreOpen) {
          closeMore();
          return;
        }
        if (closeTimer.current) clearTimeout(closeTimer.current);
        closeTimer.current = null;
        closingRef.current = false;
        setMoreClosing(false);
        setMoreOpen(true);
      }}>
        <span className="m-more-toggle-icon" aria-hidden="true">
          <svg className="m-more-dots" viewBox="0 0 24 24" width="22" height="22">
            <circle cx="5" cy="12" r="1.5" fill="currentColor" />
            <circle cx="12" cy="12" r="1.5" fill="currentColor" />
            <circle cx="19" cy="12" r="1.5" fill="currentColor" />
          </svg>
          <svg className="m-more-close" viewBox="0 0 24 24" width="22" height="22">
            <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
        <span>More</span>
      </summary>
      <nav key={moreOpen ? 'open' : 'closed'} className="m-more-panel" aria-label="More options">
        <Link className="m-more-item" href="/app/account" onClick={closeMore}>
          <span className="m-more-label">Account</span>
          <span className="m-more-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="24" height="24">
              <circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
              <path d="M5.5 20c.8-3.4 3.1-5.2 6.5-5.2s5.7 1.8 6.5 5.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
        </Link>
        <Link className="m-more-item" href="/#faq" onClick={closeMore}>
          <span className="m-more-label">Help and FAQ</span>
          <span className="m-more-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="24" height="24">
              <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
              <path d="M9.7 9.3a2.4 2.4 0 1 1 4.2 1.6c-1.1 1.1-1.9 1.5-1.9 3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              <circle cx="12" cy="17.2" r=".8" fill="currentColor" />
            </svg>
          </span>
        </Link>
        {pathname !== '/app' ? (
          <Link className="m-more-item m-more-item-primary" href="/app/create" onClick={closeMore}>
            <span className="m-more-label">New invitation</span>
            <span className="m-more-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="27" height="27">
                <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
          </Link>
        ) : null}
      </nav>
    </details>
  );

  // Keep the rail before the workspace and the bottom bar after it in keyboard
  // order. CSS exposes only the one that fits the viewport.
  return desktop ? (
    <div className="m-sidebar">
      <Link href="/" className="brand" aria-label="Gatherly home"><BrandMark /></Link>
      <span className="m-sidebar-caption">Workspace</span>
      <nav className="m-sidebar-nav" aria-label="App sections">{links}{more}</nav>
    </div>
  ) : (
    <nav className={always ? 'm-tabs m-tabs-recovery' : 'm-tabs'} aria-label="App sections">{links}{more}</nav>
  );
}
