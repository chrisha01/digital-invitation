'use client';

import type { CSSProperties } from 'react';
import type { EnvelopeTemplateProps } from './types';
import styles from './SignatureEnvelopeTemplates.module.css';

const sealInitial = (envelope: EnvelopeTemplateProps['envelope'], initial: string) => envelope.showSealInitial === false ? '' : initial;

/** Each renderer describes a different physical object, not a shared envelope skin. */
export function HeirloomFolio({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.heirloom} style={{ '--stock': envelope.color, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.heirloomCover}><span>GATHERLY · PRIVATE CORRESPONDENCE</span><b>{initial}</b><i /><small>HAND PRESSED COTTON</small></div>
    <div className={styles.heirloomSpine} /><div className={styles.heirloomSeal}><span className={styles.heirloomSealMark} /></div>
  </div>;
}

export function SilkVeil({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.silkVeil} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.silkCard}><span>AN INVITATION</span><b>{initial}</b></div>
    <div className={styles.veilLeft} /><div className={styles.veilRight} /><div className={styles.silkBand}><i /><b>{sealInitial(envelope, initial)}</b><i /></div>
  </div>;
}

export function GrandAffair({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.grandAffair} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.velvetBase}><span>GATHERLY</span><b>{initial}</b></div><div className={styles.boxInterior} />
    <div className={styles.boxLid}><span>AN EVENING TO REMEMBER</span><i>{initial}</i></div>
  </div>;
}

export function SecretGarden({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.secretGarden} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.gardenLining}><svg viewBox="0 0 600 400"><path d="M60 390Q160 280 90 70M540 390Q440 280 510 70M60 390Q180 330 240 230M540 390Q420 330 360 230"/><path d="M90 260q-60-4-68-54 55 4 68 54Zm32-70q-4-55 43-78 8 53-43 78Zm390 70q60-4 68-54-55 4-68 54Zm-32-70q4-55-43-78-8 53 43 78Z"/></svg><b>{initial}</b></div>
    <div className={styles.gardenGateLeft}><i /><i /></div><div className={styles.gardenGateRight}><i /><i /></div>
  </div>;
}

export function PostmarkLetter({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.postmarkLetter} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.letterPaper}><span>GATHERLY POST</span><b>{initial}</b><i>PERSONAL DELIVERY</i></div>
    <div className={styles.letterFoldTop} /><div className={styles.letterFoldBottom} />
    <div className={styles.postage}><span>✳</span><small>POST</small></div>
  </div>;
}

export function SculptureLock({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.sculptureLock} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.sculptureCore}><span>UNFOLD THE MOMENT</span></div>
    <div className={styles.sculpturePanelA} /><div className={styles.sculpturePanelB} /><div className={styles.sculptureLockTab}>{sealInitial(envelope, initial)}</div>
  </div>;
}

export function CelestialAperture({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.celestial} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.celestialWell}><span>GATHERLY</span><b>{initial}</b><i /></div>
    <div className={styles.orbitOne} /><div className={styles.orbitTwo} /><div className={styles.celestialCover}><span>{initial}</span></div>
  </div>;
}

export function WonderlandTheatre({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.wonderland} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.theatreBack}><span>TONIGHT’S STORY</span><b>{initial}</b><i /></div>
    <div className={styles.theatreWingLeft} /><div className={styles.theatreWingRight} /><div className={styles.theatreValance} />
  </div>;
}

export function OrigamiStar({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.origami} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.origamiWell}><b>{initial}</b><span>A SMALL NOTE, A BIG DAY</span></div>
    <svg className={styles.origamiFacet} viewBox="0 0 600 400"><path d="M0 0 300 200 0 400Z"/><path d="M600 0 300 200 600 400Z"/><path d="M0 0h600L300 200Z"/><path d="M0 400h600L300 200Z"/></svg>
  </div>;
}

export function EpoqueLace({ envelope, initial }: EnvelopeTemplateProps) {
  return <div className={styles.epoque} style={{ '--stock': envelope.color, '--lining': envelope.linerColor, '--foil': envelope.sealColor } as CSSProperties} aria-hidden="true">
    <div className={styles.epoquePaper}><span>GATHERLY · EST. WITH LOVE</span><b>{initial}</b><i>AN INVITATION</i></div>
    <div className={styles.laceOverlay}><svg viewBox="0 0 600 400"><path d="M20 20h560v360H20z M70 70h460v260H70z"/><circle cx="300" cy="200" r="112"/><circle cx="300" cy="200" r="96"/><path d="M20 100q35-55 70 0t70 0 70 0 70 0 70 0 70 0 70 0 70 0M20 300q35 55 70 0t70 0 70 0 70 0 70 0 70 0 70 0 70 0"/></svg><b>{initial}</b></div>
    <div className={styles.pearlClasp} />
  </div>;
}

