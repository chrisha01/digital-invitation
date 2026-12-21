'use client';

import { useState, type ReactNode } from 'react';
import type { Envelope } from '@/lib/types';
import ImmersiveScene from './ImmersiveScene';
import type { ImmersiveId, ScenePhase } from './scene-types';
import styles from './scene.module.css';

export function prefersStillMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export default function ImmersivePreview({ kind, envelope, recipient, monogram, card, onEdit }: {
  kind: ImmersiveId; envelope: Envelope; recipient?: string; monogram?: string; card: ReactNode; onEdit?: () => void;
}) {
  const [phase, setPhase] = useState<ScenePhase>('idle');
  function open() {
    if (phase !== 'idle') return;
    setPhase(prefersStillMotion() ? 'opened' : 'opening');
  }
  return <div className={styles.preview}>
    <ImmersiveScene kind={kind} envelope={envelope} recipient={recipient} monogram={monogram} card={card}
      phase={phase} onSettled={() => setPhase('opened')} />
    <div className={styles.controls}>
      {phase === 'idle' ? <button type="button" className="btn btn-primary" onClick={open}>Open preview</button>
        : <button type="button" className="btn btn-ghost" onClick={() => setPhase('idle')}>Reset preview</button>}
      {phase === 'opening' ? <button type="button" className="btn btn-ghost" onClick={() => setPhase('opened')}>Skip motion</button> : null}
      {onEdit ? <button type="button" className="btn btn-ghost" onClick={onEdit}>Edit materials</button> : null}
    </div>
    <span className="sr-only" role="status">{phase === 'opened' ? 'Preview opened' : ''}</span>
  </div>;
}
