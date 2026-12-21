'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Envelope } from '@/lib/types';
import ImmersiveScene from './ImmersiveScene';
import { prefersStillMotion } from './ImmersivePreview';
import type { ImmersiveId, ScenePhase } from './scene-types';
import styles from './scene.module.css';

export default function ImmersivePlayer({ kind, envelope, recipient, monogram, card, onContinue }: {
  kind: ImmersiveId; envelope: Envelope; recipient?: string | null; monogram?: string; card: ReactNode; onContinue: () => void;
}) {
  const [phase, setPhase] = useState<ScenePhase>('idle');
  const openButton = useRef<HTMLButtonElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const interacted = useRef(false);
  useEffect(() => {
    if (!interacted.current) return;
    if (phase === 'opened') continueButton.current?.focus();
    if (phase === 'idle') openButton.current?.focus();
  }, [phase]);
  const open = () => {
    if (phase === 'idle') {
      interacted.current = true;
      setPhase(prefersStillMotion() ? 'opened' : 'opening');
    }
  };
  return <div className={styles.preview}>
    <div className={styles.actionScene}>
      <ImmersiveScene kind={kind} envelope={envelope} recipient={recipient} monogram={monogram} card={card}
        phase={phase} onSettled={() => setPhase('opened')} />
      {phase === 'idle' ? <button ref={openButton} type="button" className={styles.sceneAction}
        aria-label="Open invitation packaging" onClick={open} /> : null}
    </div>
    <div className={styles.controls}>
      {phase === 'opened' ? <>
        <button ref={continueButton} type="button" className="btn btn-primary" onClick={onContinue}>View invitation &amp; RSVP</button>
        <button type="button" className="btn btn-ghost" onClick={() => setPhase('idle')}>Replay opening</button>
      </> : <button type="button" className="btn btn-ghost" onClick={onContinue}>Skip to invitation</button>}
    </div>
    <p className="envelope-hint" role="status">{phase === 'idle' ? 'Tap to open' : phase === 'opening' ? 'Opening…' : ''}</p>
  </div>;
}
