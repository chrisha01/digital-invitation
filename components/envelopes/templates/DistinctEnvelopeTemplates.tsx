'use client';

import type { CSSProperties } from 'react';
import { normalizeHex } from '@/lib/color';
import type { EnvelopeTemplateProps } from './types';
import styles from './EnvelopeTemplates.module.css';

const stock = (envelope: EnvelopeTemplateProps['envelope']) => normalizeHex(envelope.color);
const accent = (envelope: EnvelopeTemplateProps['envelope']) => normalizeHex(envelope.linerColor2);
const foil = (envelope: EnvelopeTemplateProps['envelope']) => normalizeHex(envelope.stampColor);
const sealInitial = (envelope: EnvelopeTemplateProps['envelope'], initial: string) => envelope.showSealInitial === false ? '' : initial;
const vars = (envelope: EnvelopeTemplateProps['envelope'], extra: Record<string, string>): CSSProperties => ({
  '--stock': stock(envelope), '--lining': normalizeHex(envelope.linerColor), '--accent': accent(envelope), '--foil': foil(envelope), ...extra,
} as CSSProperties);

export function OperaGatefold({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.operaLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <div className={styles.operaLining}><span /><span /><i /></div>
    <svg className={`${styles.operaDoor} ${styles.operaLeft}`} viewBox="0 0 300 400" preserveAspectRatio="none"><path d="M0 0h300v400H0z" /><path className={styles.operaFoil} d="M22 18h250v364H22z M22 98q125-128 250 0 M22 302q125 128 250 0" /><path className={styles.operaFan} d="M150 32v70m0 0-92-54m92 54 92-54m-92 54L48 85m102 17 102-17" /></svg>
    <svg className={`${styles.operaDoor} ${styles.operaRight}`} viewBox="0 0 300 400" preserveAspectRatio="none"><path d="M0 0h300v400H0z" /><path className={styles.operaFoil} d="M28 18h250v364H28z M28 98q125-128 250 0 M28 302q125 128 250 0" /><path className={styles.operaFan} d="M150 32v70m0 0-92-54m92 54 92-54m-92 54L48 85m102 17 102-17" /></svg>
    <div className={styles.operaCrest}><b>{sealInitial(envelope, initial)}</b><small>BY INVITATION</small></div>
  </div>;
}

export function VellumBellyBand({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.vellumLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <svg className={styles.vellumSprigs} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M82 352C139 290 121 202 224 82M518 352C461 290 479 202 376 82" /><path d="M144 278c-39 0-58-16-66-45 38-2 59 13 66 45Zm26-53c-35-7-48-28-48-54 34 7 50 26 48 54Zm37-62c-29-15-35-37-27-60 30 14 39 36 27 60Zm249 115c39 0 58-16 66-45-38-2-59 13-66 45Zm-26-53c35-7 48-28 48-54-34 7-50 26-48 54Zm-37-62c29-15 35-37 27-60-30 14-39 36-27 60Z" /></svg>
    <div className={styles.vellumBand}><span>GATHERED WITH LOVE</span><b>{sealInitial(envelope, initial)}</b></div>
  </div>;
}

export function SquareMailer({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.squareLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <div className={styles.squareLiner}><span>{initial}</span><i /><i /></div>
    <svg className={styles.squareFoldLeft} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M0 20 300 210 0 390Z" /></svg>
    <svg className={styles.squareFoldRight} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M600 20 300 210 600 390Z" /></svg>
    <svg className={styles.squarePocket} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M0 130 300 310 600 130v270H0Z" /><path className={styles.squareCrease} d="m0 130 300 180 300-180" /></svg>
    <svg className={styles.squareLid} viewBox="0 0 600 240" preserveAspectRatio="none"><path d="M0 0h600v56L300 228 0 56Z" /><path className={styles.squareCrease} d="m12 8 288 164L588 8" /></svg>
  </div>;
}

export function SaltwaterFolio({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.saltwaterLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <svg className={styles.saltwaterInside} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M0 0h600v400H0z" /><path d="M24 272c82-38 124 37 202 0s120 37 198 0 116 36 176 0M24 306c82-38 124 37 202 0s120 37 198 0 116 36 176 0M24 340c82-38 124 37 202 0s120 37 198 0 116 36 176 0" /></svg>
    <div className={styles.saltwaterSpine} />
    <div className={styles.saltwaterCover}><span>THE TIDE &amp; THE TIME</span><b>{initial}<i>&amp;</i>G</b><small>A COASTAL CORRESPONDENCE</small><div /></div>
  </div>;
}

export function PictureHouse({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.pictureLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <div className={styles.picturePoster}><span>ONE NIGHT ONLY</span><b>GATHERLY<br />PICTURE HOUSE</b><small>ADMIT ONE · 7:00 PM</small></div>
    <div className={styles.pictureSleeve}><div className={styles.filmPerforations} /><div className={styles.filmMark}>{initial}</div><span>TONIGHT’S FEATURE</span><i /><i /><i /><i /><div className={styles.filmPerforations} /></div>
  </div>;
}

export function SatinRibbonKeepsake({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.satinLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <div className={styles.satinPaper}><span>{initial}</span><i /></div>
    <div className={styles.satinRibbon}><span className={styles.satinVertical} /><span className={styles.satinHorizontal} /><i className={styles.satinLoopLeft} /><i className={styles.satinLoopRight} /><b /><em className={styles.satinTailLeft} /><em className={styles.satinTailRight} /></div>
  </div>;
}

export function BotanicalBanquet({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.banquetLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <div className={styles.banquetLining}><svg viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M22 360c72-55 46-154 142-244m414 244c-72-55-46-154-142-244" /><path d="M118 240c-41 3-64-17-68-51 40 0 63 17 68 51Zm20-50c-36-12-49-35-40-67 35 12 49 35 40 67Zm304 50c41 3 64-17 68-51-40 0-63 17-68 51Zm-20-50c36-12 49-35 40-67-35 12-49 35-40 67Z" /></svg><b>THE GARDEN TABLE</b></div>
    <div className={`${styles.banquetDoor} ${styles.banquetLeft}`}><span>{initial}</span><i /><i /></div><div className={`${styles.banquetDoor} ${styles.banquetRight}`}><span>MENU</span><i /><i /></div>
  </div>;
}

export function CitrusPostcardPicnic({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.citrusLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <div className={styles.citrusLining}><span>POSTCARD PICNIC</span><i /></div>
    <svg className={`${styles.citrusLid} ${styles.citrusLidLeft}`} viewBox="0 0 300 250" preserveAspectRatio="none"><path d="M0 0h300v70L0 238Z" /><path d="M42 46c23-20 45-18 62 6-25 17-46 15-62-6Zm32 19c18-1 33 8 43 25-20 2-35-7-43-25Zm31-17c18-22 42-26 67-10-20 22-43 26-67 10Z" /></svg>
    <svg className={`${styles.citrusLid} ${styles.citrusLidRight}`} viewBox="0 0 300 250" preserveAspectRatio="none"><path d="M0 0h300v238L0 70Z" /><circle cx="160" cy="82" r="42" /><circle cx="160" cy="82" r="32" /><path d="M160 42v80M120 82h80M132 54l56 56M188 54l-56 56" /></svg>
    <div className={styles.citrusSeal}>{sealInitial(envelope, initial)}</div>
  </div>;
}

export function MoonriseCorrespondence({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.moonriseLayers} style={vars(envelope, { '--monogram': `'${initial}'` })} aria-hidden="true">
    <div className={styles.moonriseLining}><svg viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M0 320q150-70 300 0t300 0M0 350q150-70 300 0t300 0" /><circle cx="300" cy="116" r="42" /><circle className={styles.moonShade} cx="322" cy="98" r="38" /><path d="m170 76 3 9 9 3-9 3-3 9-3-9-9-3 9-3zM430 184l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" /></svg><span>LET THE NIGHT BEGIN</span></div>
    <div className={styles.moonriseCover}><span>PRIVATE CORRESPONDENCE</span><b>{initial}</b><i /><small>SEALED UNDER THE MOON</small></div>
  </div>;
}
