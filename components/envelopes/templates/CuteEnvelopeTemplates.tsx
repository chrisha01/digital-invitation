'use client';

import type { CSSProperties } from 'react';
import { normalizeHex } from '@/lib/color';
import type { EnvelopeTemplateProps } from './types';
import styles from './EnvelopeTemplates.module.css';

const paperVars = (envelope: EnvelopeTemplateProps['envelope']): CSSProperties => ({
  '--stock': normalizeHex(envelope.color),
  '--lining': normalizeHex(envelope.linerColor),
  '--accent': normalizeHex(envelope.linerColor2),
  '--foil': normalizeHex(envelope.stampColor),
} as CSSProperties);
const sealInitial = (envelope: EnvelopeTemplateProps['envelope'], initial: string) => envelope.showSealInitial === false ? '' : initial;

export function BunnyPost({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.bunnyLayers} style={paperVars(envelope)} aria-hidden="true">
    <div className={styles.bunnyLining}><span>HOPPING YOUR WAY</span><i>✦</i></div>
    <svg className={styles.bunnyEarLeft} viewBox="0 0 180 300" preserveAspectRatio="none"><path d="M90 294C55 240 38 98 72 22c8-19 28-19 36 0 34 76 17 218-18 272Z" /><path d="M90 258C65 205 57 99 80 43c5-13 15-13 20 0 23 56 15 162-10 215Z" /></svg>
    <svg className={styles.bunnyEarRight} viewBox="0 0 180 300" preserveAspectRatio="none"><path d="M90 294C55 240 38 98 72 22c8-19 28-19 36 0 34 76 17 218-18 272Z" /><path d="M90 258C65 205 57 99 80 43c5-13 15-13 20 0 23 56 15 162-10 215Z" /></svg>
    <svg className={styles.bunnyPocket} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M0 132 300 312l300-180v268H0Z" /><path d="m0 132 300 180 300-180" /></svg>
    <div className={styles.bunnyButton}>{sealInitial(envelope, initial)}</div>
  </div>;
}

export function PicnicPocket({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.picnicLayers} style={paperVars(envelope)} aria-hidden="true">
    <div className={styles.picnicLining}><span>PACKED WITH JOY</span><b>{initial}</b></div>
    <div className={styles.picnicWrap}><div className={styles.picnicGingham} /><span>YOUR PLACE IS SAVED</span><i /><i /></div>
    <svg className={styles.picnicFlap} viewBox="0 0 600 300" preserveAspectRatio="none"><path d="M0 0h600v74L300 278 0 74Z" /><path d="m52 60 248 167 248-167" /></svg>
    <div className={styles.picnicSeal}>{sealInitial(envelope, initial)}</div>
  </div>;
}

export function PartyPopCarton({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.partyBoxLayers} style={paperVars(envelope)} aria-hidden="true">
    <div className={styles.partyBoxInterior}><span>THE FUN IS INSIDE</span><b>{initial}</b></div>
    <div className={`${styles.partyLid} ${styles.partyLidBack}`} />
    <div className={`${styles.partyLid} ${styles.partyLidLeft}`} />
    <div className={`${styles.partyLid} ${styles.partyLidRight}`} />
    <div className={`${styles.partyLid} ${styles.partyLidFront}`}><span>POP!</span></div>
    <svg className={styles.partyConfetti} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M104 120l8 18m63-65-5 17m326 38-9 14m-73-52 4 18M146 244l8-16m290 40 7-18m-154-8 2-16m-80-91-8 8m218 23 9 7m-99-95-2 12" /></svg>
  </div>;
}

export function LittleSproutPacket({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.sproutLayers} style={paperVars(envelope)} aria-hidden="true">
    <div className={styles.sproutPaper}><span>PLANT A LITTLE JOY</span><b>{initial}</b><small>A GATHERLY GARDEN NOTE</small></div>
    <svg className={styles.sproutFlap} viewBox="0 0 600 230" preserveAspectRatio="none"><path d="M0 0h600v54L300 218 0 54Z" /></svg>
    <svg className={styles.sproutPocket} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M0 134 300 308l300-174v266H0Z" /><path d="m0 134 300 174 300-174" /></svg>
    <svg className={styles.sproutDrawing} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M300 284V180m0 62c-42-40-76-38-100-17 29 28 62 32 100 17Zm0-38c38-37 70-35 94-18-25 28-57 34-94 18Z" /><circle cx="300" cy="169" r="8" /></svg>
  </div>;
}

export function StarMail({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.starMailLayers} style={paperVars(envelope)} aria-hidden="true">
    <div className={styles.starMailLining}><span>WISHING YOU A LITTLE MAGIC</span><i>✦</i></div>
    <svg className={`${styles.starPoint} ${styles.starPointTop}`} viewBox="0 0 300 230" preserveAspectRatio="none"><path d="M0 0h300L150 220Z" /></svg>
    <svg className={`${styles.starPoint} ${styles.starPointRight}`} viewBox="0 0 300 230" preserveAspectRatio="none"><path d="M0 0h300L150 220Z" /></svg>
    <svg className={`${styles.starPoint} ${styles.starPointBottom}`} viewBox="0 0 300 230" preserveAspectRatio="none"><path d="M0 0h300L150 220Z" /></svg>
    <svg className={`${styles.starPoint} ${styles.starPointLeft}`} viewBox="0 0 300 230" preserveAspectRatio="none"><path d="M0 0h300L150 220Z" /></svg>
    <div className={styles.starSeal}>{sealInitial(envelope, initial)}</div>
  </div>;
}
