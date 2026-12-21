'use client';

import { lazy, Suspense, useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import type { Envelope } from '@/lib/types';
import { readableOn } from '@/lib/color';
import { Frame, Materials, type Art } from './scene-art';
import type { ImmersiveId, ScenePhase } from './scene-types';
import styles from './scene.module.css';

const renderers = {
  'immersive-imperial-vault': lazy(() => import('./Vault')),
  'immersive-celestial-letter': lazy(() => import('./Celestial')),
  'immersive-secret-garden': lazy(() => import('./Garden')),
  'immersive-grand-theatre': lazy(() => import('./Theatre')),
  'immersive-crystal-chamber': lazy(() => import('./Crystal')),
  'immersive-japanese-puzzle': lazy(() => import('./Puzzle')),
};

function ReadyRenderer({ kind, art, onReady }: { kind: ImmersiveId; art: Art; onReady: () => void }) {
  const Renderer = renderers[kind];
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(onReady); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [kind, onReady]);
  return <Renderer a={art} />;
}

export default function ImmersiveScene({ kind, envelope, recipient, monogram, card, phase, onSettled, onReady, showRecipient = true }: {
  kind: ImmersiveId; envelope: Envelope; recipient?: string | null; card?: ReactNode;
  monogram?: string | null; phase: ScenePhase; onSettled?: () => void; onReady?: () => void; showRecipient?: boolean;
}) {
  const id = `scene-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const initial = envelope.showSealInitial === false ? '' : (monogram ?? '').trim().charAt(0).toUpperCase();
  const a = { id, stock: envelope.color, lining: envelope.linerColor, foil: envelope.sealColor, initial };
  const [ready, setReady] = useState(false);
  const markReady = useCallback(() => { setReady(true); }, []);
  useEffect(() => { if (ready) onReady?.(); }, [ready, onReady]);
  const visualPhase = ready ? phase : 'idle';
  const name = recipient?.trim() || 'Guest name';
  return <div className={styles.scene} data-kind={kind} data-phase={visualPhase}>
    <svg className={styles.back} viewBox="0 0 600 500" aria-hidden="true">
      <Materials a={a} /><Frame a={a} kind={kind} />
    </svg>
    <div className={styles.cardSeat} aria-hidden={visualPhase !== 'opened'}>{card}</div>
    {kind === 'immersive-imperial-vault' && <Suspense fallback={null}>
      <ReadyRenderer kind={kind} art={a} onReady={markReady} />
    </Suspense>}
    <svg className={styles.front} viewBox="0 0 600 500" aria-hidden="true">
      {kind !== 'immersive-imperial-vault' && <Suspense fallback={<rect x="145" y="58" width="310" height="376" fill={a.stock} />}>
        <ReadyRenderer kind={kind} art={a} onReady={markReady} />
      </Suspense>}
      {showRecipient ? <g className={styles.recipient}>
        <rect x="205" y="449" width="190" height="28" rx="2" fill={`url(#${id}-stock)`} />
        <text x="300" y="468" textAnchor="middle"
        fontFamily={envelope.font || 'Georgia, serif'} fontSize={name.length > 28 ? 14 : 18}
        fill={readableOn(a.stock)}>{name.length > 48 ? name.slice(0,47)+'…' : name}</text>
      </g> : null}
    </svg>
    {visualPhase === 'opening' ? <span className={styles.completion} aria-hidden="true"
      onAnimationEnd={(event) => { if (event.target === event.currentTarget) onSettled?.(); }} /> : null}
  </div>;
}
