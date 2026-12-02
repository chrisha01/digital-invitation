'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Only the decorative artwork waits for the viewport; the copy is server rendered. */
export default function HeroMail({ envelope, card }: { envelope: ReactNode; card: ReactNode }) {
  const artwork = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState<'waiting' | 'playing' | 'still'>('waiting');

  useEffect(() => {
    const node = artwork.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      setOpening('still');
      return;
    }

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const entryThreshold = 0.12;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (!entry || preference.matches) return;
      if (!entry.isIntersecting || entry.intersectionRatio === 0) {
        // Drop the animation only when no artwork is visible. A small scroll
        // around the entry threshold must not snap the card shut on screen.
        setOpening('waiting');
      } else if (entry.intersectionRatio >= entryThreshold) {
        setOpening('playing');
      }
    }, { threshold: [0, entryThreshold] });

    const syncObservation = () => {
      observer.disconnect();
      observer.takeRecords();
      if (preference.matches) {
        setOpening('still');
      } else {
        setOpening('waiting');
        observer.observe(node);
      }
    };
    syncObservation();
    preference.addEventListener('change', syncObservation);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', syncObservation);
    };
  }, []);

  return (
    <div className="hero-art" ref={artwork} aria-hidden="true" data-opening={opening}>
      <div className="hero-art-envelope">{envelope}</div>
      <div className="hero-art-pocket-mask">
        <div className="hero-art-card">{card}</div>
      </div>
    </div>
  );
}
