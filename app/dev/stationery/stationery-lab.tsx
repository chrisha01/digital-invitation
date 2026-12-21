'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ImmersiveScene from '@/components/immersive/ImmersiveScene';
import InvitationCard from '@/components/InvitationCard';
import type { ImmersiveId, ScenePhase } from '@/components/immersive/scene-types';
import type { Envelope, Invitation } from '@/lib/types';

type Entry = {
  name: string; kind: ImmersiveId; envelope: Envelope;
  artwork: Pick<Invitation, 'designSlug' | 'card'>;
};

export default function StationeryLab({ designs }: { designs: Entry[] }) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<ScenePhase>('idle');
  const [size, setSize] = useState<'mobile' | 'desktop'>('desktop');
  const [reduced, setReduced] = useState(false);
  const [inspect, setInspect] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const [colors, setColors] = useState<Record<string, string>>({});
  const scene = useRef<HTMLDivElement>(null);
  const design = designs[index];
  const envelope = { ...design.envelope, ...colors };

  useEffect(() => {
    if (!ready || !inspect || phase !== 'opening') return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        scene.current?.getAnimations({ subtree: true }).forEach(animation => {
          animation.pause();
          animation.currentTime = 0;
        });
      });
    });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [inspect, phase, ready]);

  function reset() { setPhase('idle'); setInspect(false); setProgress(0); }
  function scrub(value: number) {
    setProgress(value);
    scene.current?.getAnimations({ subtree: true }).forEach(animation => {
      animation.pause();
      animation.currentTime = value * 26;
    });
  }
  return <main style={{ padding: '1.5rem', maxWidth: 960, margin: 'auto' }}>
    <h1>Stationery lab</h1>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
      <label>Experience <select value={index} onChange={e => {
        setIndex(Number(e.target.value)); setColors({}); setReady(false); reset();
      }}>{designs.map((item, i) => <option key={item.kind} value={i}>{item.name}</option>)}</select></label>
      <label>Viewport <select value={size} onChange={e => setSize(e.target.value as typeof size)}>
        <option value="desktop">Desktop</option><option value="mobile">Mobile</option>
      </select></label>
      <label><input type="checkbox" checked={reduced} onChange={e => { setReduced(e.target.checked); reset(); }} /> Reduced motion</label>
      {(['color', 'linerColor', 'sealColor'] as const).map(key => <label key={key}>
        {key === 'color' ? 'Material' : key === 'linerColor' ? 'Lining' : 'Metal'}{' '}
        <input type="color" value={envelope[key]} onChange={e => setColors(old => ({ ...old, [key]: e.target.value }))} />
      </label>)}
    </div>
    <div ref={scene} style={{ width: '100%', maxWidth: size === 'mobile' ? 360 : 720,
      margin: '1.5rem auto', background: '#e8e1d5', borderRadius: 12 }}>
      <ImmersiveScene key={design.kind} kind={design.kind} envelope={envelope} recipient="Alex Morgan"
        card={<InvitationCard inv={design.artwork} />} phase={phase}
        onReady={onReady}
        onSettled={() => { if (!inspect) setPhase('opened'); }} />
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.75rem' }}>
      <button className="btn btn-primary" disabled={!ready || phase !== 'idle'} onClick={() => {
        setInspect(false); setPhase(reduced ? 'opened' : 'opening');
      }}>Open</button>
      <button className="btn btn-ghost" onClick={reset}>Reset</button>
      <button className="btn btn-ghost" disabled={reduced || !ready || phase !== 'idle'} onClick={() => {
        setInspect(true); setProgress(0); setPhase('opening');
      }}>Inspect frames</button>
      <span role="status">State · {phase}</span>
    </div>
    {inspect && <label>Frame {progress}% <input type="range" min="0" max="100" step="1"
      value={progress} onChange={e => scrub(Number(e.target.value))} /></label>}
  </main>;
}
