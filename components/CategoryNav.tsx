'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';

/**
 * The occasion chips above the gallery. On a phone the row scrolls sideways,
 * so a selected chip can land past the right edge on load; move the scroller
 * (never the chips) to bring it into the middle of the row.
 */
export default function CategoryNav({
  categories,
  active,
}: {
  categories: string[];
  active: string | null;
}) {
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const nav = navRef.current;
    const chip = nav?.querySelector<HTMLElement>('.cat-chip.is-on');
    if (!nav || !chip) return;

    const reveal = () => {
      // A wide screen wraps the row instead of scrolling it, so there is nothing to move.
      if (nav.scrollWidth <= nav.clientWidth) return;
      const navBox = nav.getBoundingClientRect();
      const chipBox = chip.getBoundingClientRect();
      const centred =
        chipBox.left - navBox.left + nav.scrollLeft - (nav.clientWidth - chipBox.width) / 2;
      nav.scrollLeft = Math.max(0, Math.min(centred, nav.scrollWidth - nav.clientWidth));
    };

    reveal();
    // Chip widths settle once the webfont lands.
    document.fonts.ready.then(reveal);
  }, [active]);

  return (
    <nav className="cat-nav" aria-label="Design categories" ref={navRef}>
      <Link
        className={active ? 'cat-chip' : 'cat-chip is-on'}
        aria-current={active === null ? 'true' : undefined}
        href="/#designs"
        scroll={false}
      >
        All
      </Link>
      {categories.map((name) => (
        <Link
          key={name}
          className={active === name ? 'cat-chip is-on' : 'cat-chip'}
          aria-current={active === name ? 'true' : undefined}
          href={`/?category=${encodeURIComponent(name)}#designs`}
          scroll={false}
        >
          {name}
        </Link>
      ))}
    </nav>
  );
}
