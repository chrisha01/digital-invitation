'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './HeroMail.module.css';

type Scene = { id: string; envelope: ReactNode; card: ReactNode };
type Phase = 'waiting' | 'opening' | 'hold' | 'closing' | 'leaving' | 'hidden' | 'arriving';

/** Move one piece of stationery at a time, switching designs while the envelope is closed. */
export default function HeroMail({ scenes }: { scenes: Scene[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('waiting');
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReduced(motion.matches);
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting && !document.hidden);
    }, { threshold: 0.25 }) : null;
    const updateVisibility = () => {
      if (document.hidden) setVisible(false);
      else if (observer) {
        observer.unobserve(element);
        observer.observe(element);
      } else setVisible(true);
    };
    updateMotion();
    motion.addEventListener('change', updateMotion);
    document.addEventListener('visibilitychange', updateVisibility);
    if (observer) observer.observe(element);
    else updateVisibility();
    return () => {
      observer?.disconnect();
      motion.removeEventListener('change', updateMotion);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);

  useEffect(() => {
    if (!visible || reduced || scenes.length < 2) {
      setPhase('hold');
      setIndex(0);
      return;
    }
    let timer: number;
    let current = 0;
    const schedule = (fn: () => void, delay: number) => { timer = window.setTimeout(fn, delay); };
    const open = () => {
      setPhase('opening');
      schedule(() => {
        setPhase('hold');
        schedule(() => {
          setPhase('closing');
          schedule(() => {
            setPhase('leaving');
            schedule(() => {
              current = (current + 1) % scenes.length;
              setIndex(current);
              setPhase('hidden');
              schedule(() => {
                setPhase('arriving');
                schedule(open, 400);
              }, 50);
            }, 300);
          }, 1500);
        }, 3200);
      }, 1800);
    };
    setIndex(0);
    setPhase('waiting');
    schedule(open, 150);
    return () => window.clearTimeout(timer);
  }, [visible, reduced, scenes.length]);

  const scene = scenes[index] ?? scenes[0];
  // Keep the finished open keyframes applied while the letter is displayed.
  const opening = !visible || reduced ? 'still' : phase === 'opening' || phase === 'hold' ? 'playing'
    : phase === 'closing' ? 'closing' : 'waiting';

  return <div ref={stage} className={styles.preview} aria-hidden="true">
    {scene && <div className={`${styles.scene} ${phase === 'leaving' || phase === 'hidden' ? styles.hidden : ''}`}>
      <div key={`${scene.id}:${phase === 'closing' ? 'return' : 'forward'}`}
        className="hero-art" data-scene={scene.id} data-opening={opening}>
        <div className="hero-art-envelope">{scene.envelope}</div>
        <div className="hero-art-pocket-mask">
          <div className="hero-art-card">{scene.card}</div>
        </div>
      </div>
    </div>}
  </div>;
}
