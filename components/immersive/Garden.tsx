import type { CSSProperties } from 'react';
import { type Art, paint, pivot } from './scene-art';
import styles from './scene.module.css';

// Broad overlapping petals on an elliptical bed cover the card's corners too.
function point(angle: number, radius: number): [number, number] {
  return [300 + Math.cos(angle)*203*radius, 246 + Math.sin(angle)*248*radius];
}
const xy = ([x,y]: [number, number]) => `${x.toFixed(2)} ${y.toFixed(2)}`;

export default function Garden({ a }: { a: Art }) {
  return <>
    {Array.from({ length: 10 }, (_, i) => {
      const angle = -Math.PI/2 + i*Math.PI/5;
      const skew = i%2 ? .035 : -.035;
      const shape = `M300 246
        C${xy(point(angle-.68, .34))} ${xy(point(angle-.49, .76))} ${xy(point(angle-.34, .94))}
        C${xy(point(angle-.19, 1.055+skew))} ${xy(point(angle+.19, 1.055+skew))} ${xy(point(angle+.34, .94))}
        C${xy(point(angle+.49, .76))} ${xy(point(angle+.68, .34))} 300 246Z`;
      const [tipX, tipY] = point(angle, 1);
      return <g key={i} className={styles.petal} style={{
        ...pivot(300, 246, 180 + i*75),
        '--travel-x': `${(tipX-300)*.76}px`, '--travel-y': `${(tipY-246)*.76}px`,
        '--turn': `${i%2 ? 76 : 88}deg`,
      } as CSSProperties}>
        <path d={shape} fill="#26382b" opacity=".3" transform="translate(2 4)" />
        <path d={shape} fill={i%3 === 0 ? paint(a, 'lining') : paint(a, 'petal')} stroke={a.foil} strokeOpacity=".7" strokeWidth="1" />
        <path d={`M300 246 Q${xy(point(angle+skew, .52))} ${xy(point(angle, .96))}`}
          fill="none" stroke={a.foil} strokeOpacity=".8" strokeWidth="1.4" />
        {[.32,.47,.62,.76].map(t => <path key={t}
          d={`M${xy(point(angle-.26, t+.12))} Q${xy(point(angle-.08, t+.03))} ${xy(point(angle, t))}
            Q${xy(point(angle+.08, t+.03))} ${xy(point(angle+.26, t+.12))}`}
          fill="none" stroke={a.foil} strokeOpacity=".5" strokeWidth=".9" />)}
      </g>;
    })}
    <g className={styles.flower} style={pivot(300,246)}>
      {Array.from({length:10}, (_,i) => <ellipse key={i} cx="300" cy="228" rx="9" ry="19"
        transform={`rotate(${i*36} 300 246)`} fill={paint(a,'lining')} stroke={a.foil} strokeWidth="1.3" />)}
      <circle cx="300" cy="246" r="9" fill={paint(a,'metal')} />
      {a.initial && <text x="300" y="249" textAnchor="middle" fontSize="8" fontFamily="Georgia,serif" fill={a.stock}>{a.initial}</text>}
    </g>
  </>;
}
