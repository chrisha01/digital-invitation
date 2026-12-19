'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import BrandMark from '@/components/BrandMark';
import GatherlyIcon from '@/components/GatherlyIcon';
import NotificationLink from './NotificationLink';

const TABS = [
  {
    href: '/app',
    label: 'Invitations',
    icon: <GatherlyIcon name="mail" size={22} />,
  },
  {
    href: '/app/designs',
    label: 'Designs',
    icon: <GatherlyIcon name="design" size={22} />,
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
      if (event.target instanceof Element && event.target.closest('[data-notification-popover]')) return;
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
          <GatherlyIcon name="more" size={22} className="m-more-dots" />
          <svg className="m-more-close" viewBox="0 0 24 24" width="22" height="22">
            <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
        <span>More</span>
      </summary>
      <nav key={moreOpen ? 'open' : 'closed'} className="m-more-panel" aria-label="More options">
        {!desktop && <NotificationLink menu />}
        <Link className="m-more-item" href="/app/account" onClick={closeMore}>
          <span className="m-more-label">Account</span>
          <span className="m-more-icon" aria-hidden="true">
            <GatherlyIcon name="user" size={24} />
          </span>
        </Link>
        <Link className="m-more-item" href="/#faq" onClick={closeMore}>
          <span className="m-more-label">Help and FAQ</span>
          <span className="m-more-icon" aria-hidden="true">
            <GatherlyIcon name="help" size={24} />
          </span>
        </Link>
        {pathname !== '/app' ? (
          <Link className="m-more-item m-more-item-primary" href="/app/create" onClick={closeMore}>
            <span className="m-more-label">New invitation</span>
            <span className="m-more-icon" aria-hidden="true">
            <GatherlyIcon name="plus" size={24} />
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
      <nav className="m-sidebar-nav" aria-label="App sections">{links}<NotificationLink />{more}</nav>
    </div>
  ) : (
    <nav className={always ? 'm-tabs m-tabs-recovery' : 'm-tabs'} aria-label="App sections">{links}{more}</nav>
  );
}
