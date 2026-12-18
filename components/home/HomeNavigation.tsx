'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import BrandMark from '@/components/BrandMark';
import SignOutButton from '@/components/SignOutButton';
import { IconLabel } from '@/components/GatherlyIcon';

const sections = [
  ['#designs', 'Designs', 'design'],
  ['#how', 'How it works', 'layers'],
  ['#suite', 'Pages & Moments', 'layers'],
  ['#faq', 'FAQ', 'help'],
] as const;

export default function HomeNavigation({ signedIn }: { signedIn: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 12);
    const dismiss = (event: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) {
        if (menu.current.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
        menu.current.open = false;
      }
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    document.addEventListener('pointerdown', dismiss);
    return () => {
      window.removeEventListener('scroll', update);
      document.removeEventListener('pointerdown', dismiss);
    };
  }, []);

  const accountLink = signedIn ? (
    <Link className="btn btn-ghost btn-small" href="/app">Your invitations</Link>
  ) : (
    <Link className="btn btn-ghost btn-small" href="/signin">Sign in</Link>
  );

  return (
    <header className="home-nav-shell" data-scrolled={scrolled}>
      <div className="home-nav">
        <Link className="brand" href="/" aria-label="Gatherly home"><BrandMark /></Link>
        <nav className="home-jumps" aria-label="Sections">
          {sections.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          <Link href="/discover">Explore events</Link>
        </nav>
        <nav className="home-links" aria-label="Account navigation">
          {accountLink}
          {signedIn && <SignOutButton />}
        </nav>
        <details className="home-menu" ref={menu} onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }} onKeyDown={(event) => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return;
          event.preventDefault();
          event.currentTarget.open = false;
          trigger.current?.focus({ preventScroll: true });
        }}>
          <summary ref={trigger}>
            Menu <span className="home-menu-icon" aria-hidden="true" />
          </summary>
          <nav className="home-menu-panel" aria-label="Mobile navigation">
            {sections.map(([href, label, icon]) => (
              <a key={href} href={href} onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                if (menu.current) menu.current.open = false;
                document.getElementById(href.slice(1))?.focus({ preventScroll: true });
              }}><IconLabel name={icon}>{label}</IconLabel></a>
            ))}
            <Link href="/discover" onClick={() => { if (menu.current) menu.current.open = false; }}><IconLabel name="compass">Explore events</IconLabel></Link>
            <div className="home-menu-account">{accountLink}{signedIn && <SignOutButton />}</div>
          </nav>
        </details>
      </div>
    </header>
  );
}
