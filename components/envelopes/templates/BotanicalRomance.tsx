'use client';

import { useId } from 'react';
import { normalizeHex, readableOn } from '@/lib/color';
import type { EnvelopeTemplateProps } from './types';
import styles from './EnvelopeTemplates.module.css';

export default function BotanicalRomance({ envelope, initial }: EnvelopeTemplateProps) {
  const id = useId().replaceAll(':', '');
  const paper = normalizeHex(envelope.color);
  const lining = normalizeHex(envelope.linerColor);
  const olive = normalizeHex(envelope.linerColor2);
  const wax = normalizeHex(envelope.sealColor);
  const monogramInk = readableOn(wax);

  return (
    <div className={styles.botanical} aria-hidden="true">
      {/* The open back and lining sit behind the independently cut paper folds. */}
      <svg className={styles.liner} viewBox="0 0 600 400" preserveAspectRatio="none">
        <path d="M0 0H600V282L300 174 0 282Z" fill={lining} />
        <path d="M15 0H585V250L300 150 15 250Z" fill="none" stroke={normalizeHex(envelope.stampColor)} strokeOpacity=".34" strokeWidth="1.2" />
        <path d="M24 4H576V236L300 142 24 236Z" fill="none" stroke="#fffdf7" strokeOpacity=".5" strokeWidth="1" />
      </svg>

      <svg className={styles.leftFold} data-paper-layer="left-fold" viewBox="0 0 600 400" preserveAspectRatio="none">
        <path d="M0 0L300 190 0 400Z" fill={paper} />
        <path d="M4 9L288 190 4 388" fill="none" stroke="#fffdf7" strokeOpacity=".48" strokeWidth="2" />
        <path d="M0 0L300 190" fill="none" stroke={olive} strokeOpacity=".28" strokeWidth="1.5" />
      </svg>

      <svg className={styles.rightFold} data-paper-layer="right-fold" viewBox="0 0 600 400" preserveAspectRatio="none">
        <path d="M600 0L300 190 600 400Z" fill={paper} />
        <path d="M596 9L312 190 596 388" fill="none" stroke="#fffdf7" strokeOpacity=".48" strokeWidth="2" />
        <path d="M600 0L300 190" fill="none" stroke={olive} strokeOpacity=".28" strokeWidth="1.5" />
      </svg>

      <svg className={styles.pocket} data-paper-layer="pocket" viewBox="0 0 600 400" preserveAspectRatio="none">
        <path d="M0 0L300 188 600 0V400H0Z" fill={paper} />
        <path d="M0 2L300 187 600 2" fill="none" stroke={olive} strokeOpacity=".36" strokeWidth="1.5" />
        <path d="M12 398V20L300 198 588 20V398" fill="none" stroke="#fffdf7" strokeOpacity=".38" strokeWidth="1.3" />
        <path d="M0 0L300 188 600 0" fill="none" stroke="#6e6048" strokeOpacity=".12" strokeWidth="3" />
      </svg>

      {/* Original olive sprigs are vectors and stay crisp at every preview size. */}
      <svg className={styles.botanicalArt} viewBox="0 0 600 400" preserveAspectRatio="none">
        <g fill="none" stroke={olive} strokeLinecap="round" strokeLinejoin="round">
          <path d="M62 344C95 306 113 269 130 222c15-40 30-68 57-99" strokeWidth="2.2" />
          <path d="M88 312c-23-2-39-13-47-32 24-3 41 8 47 32ZM111 272c-22-1-38-12-46-31 23-4 39 7 46 31ZM130 232c-20-3-33-15-37-34 21 0 34 11 37 34ZM152 190c-18-5-28-17-30-35 19 2 30 13 30 35ZM164 162c-4-20 3-35 22-46 5 19-2 35-22 46Z" fill={lining} fillOpacity=".94" strokeWidth="1.5" />
          <path d="M536 344c-33-38-51-75-68-122-15-40-30-68-57-99" strokeWidth="2.2" />
          <path d="M510 312c23-2 39-13 47-32-24-3-41 8-47 32ZM487 272c22-1 38-12 46-31-23-4-39 7-46 31ZM468 232c20-3 33-15 37-34-21 0-34 11-37 34ZM446 190c18-5 28-17 30-35-19 2-30 13-30 35ZM434 162c4-20-3-35-22-46-5 19 2 35 22 46Z" fill={lining} fillOpacity=".94" strokeWidth="1.5" />
          <circle cx="210" cy="82" r="2.4" fill={normalizeHex(envelope.stampColor)} stroke="none" />
          <circle cx="390" cy="82" r="2.4" fill={normalizeHex(envelope.stampColor)} stroke="none" />
        </g>
      </svg>

      <svg className={styles.flap} data-paper-layer="flap" viewBox="0 0 600 250" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`${id}-flap-stock`} x1="0" y1="0" x2=".8" y2="1">
            <stop offset="0" stopColor="#fffdf7" stopOpacity=".78" />
            <stop offset=".48" stopColor={paper} />
            <stop offset="1" stopColor="#75664e" stopOpacity=".13" />
          </linearGradient>
        </defs>
        <path d="M0 0H600V215Q300 89 0 215Z" fill={`url(#${id}-flap-stock)`} />
        <path d="M18 2H582V199Q300 83 18 199Z" fill={lining} fillOpacity=".72" />
        <path d="M20 5H580V193Q300 81 20 193Z" fill="none" stroke="#fffdf7" strokeOpacity=".72" strokeWidth="1.5" />
        <path d="M0 215Q300 89 600 215" fill="none" stroke={olive} strokeOpacity=".45" strokeWidth="1.4" />
      </svg>

      {envelope.seal !== 'none' ? (
        <svg className={styles.waxSeal} data-paper-layer="seal" viewBox="0 0 100 100">
          <defs>
            <radialGradient id={`${id}-wax`} cx="32%" cy="22%" r="80%">
              <stop offset="0" stopColor="#fff" stopOpacity=".4" />
              <stop offset=".28" stopColor={wax} />
              <stop offset="1" stopColor="#30251d" stopOpacity=".62" />
            </radialGradient>
          </defs>
          <path d="M50 4C57 8 63 6 68 12c8 1 11 7 12 14 7 5 8 12 5 19 4 8 2 15-4 21 0 8-5 13-13 15-4 8-11 10-19 7-7 5-14 4-20-1-8 2-15-1-18-9-8-3-11-9-9-17-6-6-6-13-2-20-3-8 0-15 8-19 2-8 8-12 16-12 7-6 14-6 21-2Z" fill={`url(#${id}-wax)`} stroke="#fff8e9" strokeOpacity=".65" strokeWidth="1.2" />
          <path d="M50 17v65M30 50h40" stroke={monogramInk} strokeOpacity=".2" strokeWidth="1" />
          <path className={styles.sealCrack} d="m47 35 5 8-6 5 8 7-5 5 4 7" fill="none" stroke={monogramInk} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          {envelope.showSealInitial !== false ? <text x="50" y="61" textAnchor="middle" fill={monogramInk} fontFamily="Georgia, serif" fontSize="34" fontStyle="italic">{initial}</text> : null}
        </svg>
      ) : null}
    </div>
  );
}
