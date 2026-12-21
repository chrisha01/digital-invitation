import { type Art, paint, pivot } from './scene-art';
import styles from './scene.module.css';

export default function Puzzle({ a }: { a: Art }) {
  const lattice = `${a.id}-lattice`;
  return <>
    <defs><pattern id={lattice} width="36" height="36" patternUnits="userSpaceOnUse">
      <path d="M18 0 36 18 18 36 0 18ZM0 0l36 36M36 0 0 36" fill="none" stroke="#f0cd97" strokeOpacity=".7" strokeWidth="1.5" />
    </pattern></defs>
    {[0,3,1,2].map(i => {
      const x=145+i*77.5, outer=i===0 || i===3;
      return <g key={i} className={styles[`panel${i}`]}
        style={pivot(0,0, outer ? 550 : 1200)}>
        <rect x={x} y="54" width="77.5" height="380" rx="2" fill={paint(a,'stock')} stroke="#593b27" strokeWidth="2" />
        <rect x={x+3} y="57" width="71.5" height="374" fill={paint(a,'wood')} />
        <rect x={x+10} y="68" width="57.5" height="352" fill={`url(#${lattice})`} stroke="#5d402b" strokeWidth="2" />
        <path d={`M${x+5} 59h67.5M${x+5} 429h67.5`} stroke="#e3bb83" strokeWidth="2" />
      </g>;
    })}
    <g className={styles.woodRail} style={pivot(300,246)}>
      <rect x="270" y="235" width="60" height="20" rx="2" fill={paint(a,'metal')} stroke="#593b27" />
      <path d="M280 245h40" stroke="#694a2f" strokeWidth="2" />
      {a.initial ? <text x="300" y="249" textAnchor="middle" fontSize="12" fontFamily="Georgia,serif" fill={a.stock}>{a.initial}</text> : null}
    </g>
  </>;
}

