'use client';

import type { CSSProperties } from 'react';
import { normalizeHex } from '@/lib/color';
import type { EnvelopeTemplateProps } from './types';
import styles from './EnvelopeTemplates.module.css';

const style = (envelope: EnvelopeTemplateProps['envelope']): CSSProperties => ({
  '--stock': normalizeHex(envelope.color),
  '--lining': normalizeHex(envelope.linerColor),
  '--accent': normalizeHex(envelope.linerColor2),
  '--foil': normalizeHex(envelope.stampColor),
} as CSSProperties);
const sealInitial = (envelope: EnvelopeTemplateProps['envelope'], initial: string) => envelope.showSealInitial === false ? '' : initial;

export function HalloweenWindow({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.halloweenLayers} style={style(envelope)} aria-hidden="true">
    <div className={styles.halloweenInterior}><span>AN INVITATION AFTER DARK</span><i /></div>
    <svg className={styles.halloweenShutter} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M0 0h600v400H0z" /><path className={styles.halloweenArch} d="M188 330V164a112 112 0 0 1 224 0v166z" /><circle cx="300" cy="96" r="27" /><path d="m300 54 5 13 14 1-11 9 4 14-12-8-12 8 4-14-11-9 14-1z" /></svg>
    <div className={styles.halloweenSeal}>{sealInitial(envelope, initial)}</div>
  </div>;
}

export function LunarRedPacket({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.redPacketLayers} style={style(envelope)} aria-hidden="true">
    <div className={styles.redPacketInner}><span>新年快乐</span><i>福</i><small>HAPPY NEW YEAR</small></div>
    <div className={styles.redPacketSleeve}><span>GATHER IN GOOD FORTUNE</span><b>{initial}</b><i /><i /></div>
  </div>;
}

export function DiwaliLantern({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.diwaliLayers} style={style(envelope)} aria-hidden="true">
    <div className={styles.diwaliInterior}><span>LET THE EVENING GLOW</span></div>
    <svg className={styles.diwaliPetals} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M300 30c38 42 44 91 0 132-44-41-38-90 0-132Zm0 208c38 42 44 91 0 132-44-41-38-90 0-132ZM130 200c42-38 91-44 132 0-41 44-90 38-132 0Zm208 0c42-38 91-44 132 0-41 44-90 38-132 0ZM180 80c57 8 93 42 88 99-57-5-91-42-88-99Zm152 141c57 8 93 42 88 99-57-5-91-42-88-99ZM420 80c-57 8-93 42-88 99 57-5 91-42 88-99ZM268 221c-57 8-93 42-88 99 57-5 91-42 88-99Z" /><circle cx="300" cy="200" r="35" /></svg>
    <div className={styles.diwaliCover}><span>दीपावली</span><b>{initial}</b><small>FESTIVAL OF LIGHTS</small></div>
  </div>;
}

export function EidAccordion({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.eidLayers} style={style(envelope)} aria-hidden="true">
    <div className={styles.eidSky}><span>عيد مبارك</span><i /><small>PEACE, JOY &amp; GOOD COMPANY</small></div>
    <svg className={styles.eidLeft} viewBox="0 0 300 400" preserveAspectRatio="none"><path d="M0 0h300v400H0z" /><path d="M36 360V170a114 114 0 0 1 228 0v190M72 360V174a78 78 0 0 1 156 0v186M150 64v296" /></svg>
    <svg className={styles.eidRight} viewBox="0 0 300 400" preserveAspectRatio="none"><path d="M0 0h300v400H0z" /><path d="M36 360V170a114 114 0 0 1 228 0v190M72 360V174a78 78 0 0 1 156 0v186M150 64v296" /></svg>
    <div className={styles.eidCrest}>{sealInitial(envelope, initial)}<i>✦</i></div>
  </div>;
}

export function DiplomaScroll({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.diplomaLayers} style={style(envelope)} aria-hidden="true">
    <div className={styles.diplomaPaper}><span>THE NEXT CHAPTER</span><b>{initial}</b><small>CLASS OF TODAY · DREAMS OF TOMORROW</small></div>
    <div className={styles.diplomaRoll}><i /><i /><span>WITH PRIDE &amp; JOY</span><b>{initial}</b><em /></div>
  </div>;
}

export function SpringPetalFold({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.springLayers} style={style(envelope)} aria-hidden="true">
    <div className={styles.springLining}><span>THE SEASON OF GATHERING</span><b>{initial}</b></div>
    <svg className={styles.springSprig} viewBox="0 0 600 400" preserveAspectRatio="none"><path d="M300 360c-12-82 6-172 0-272M300 252c-86-62-144-44-174-16 50 39 108 43 174 16Zm4-88c70-62 123-55 157-32-41 44-93 56-157 32Zm-2 146c77-50 124-35 156-6-45 35-96 44-156 6Z" /></svg>
    <svg className={styles.springPetalTop} viewBox="0 0 600 240" preserveAspectRatio="none"><path d="M0 0h600L300 230Z" /><path d="M260 155c-23-26-5-53 18-39 16-30 52-9 34 19-12 20-34 35-34 35s-9-7-18-15Z" /></svg>
    <svg className={styles.springPetalLeft} viewBox="0 0 300 400" preserveAspectRatio="none"><path d="M0 0 300 200 0 400Z" /></svg>
    <svg className={styles.springPetalRight} viewBox="0 0 300 400" preserveAspectRatio="none"><path d="M300 0 0 200 300 400Z" /></svg>
    <div className={styles.springSeal}>{sealInitial(envelope, initial)}</div>
  </div>;
}
