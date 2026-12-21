import { type Art, paint, pivot } from './scene-art';
import styles from './scene.module.css';

export default function Celestial({ a }: { a: Art }) {
  return <>
    <g className={styles.celestialFlap} style={pivot(300, 58, 220)}>
      <path d="M145 58H455V195L300 282 145 195Z" fill={paint(a, 'stock')} stroke={a.foil} strokeWidth="1.5" />
      <path d="M154 65H446L300 268Z" fill={paint(a, 'grain')} stroke={a.foil} strokeOpacity=".6" />
      <g fill="none" stroke={a.foil} strokeOpacity=".8" strokeWidth="1">
        <path d="M189 91l35 23 31-30 37 43 39-23 37 23 37-37" />
        {[[189,91],[224,114],[255,84],[292,127],[331,104],[368,127],[405,90]].map(([x,y]) =>
          <circle key={x} cx={x} cy={y} r="2.8" fill={a.foil} />)}
        <ellipse cx="300" cy="157" rx="46" ry="14" transform="rotate(-18 300 157)" />
      </g>
    </g>
    <g className={styles.celestialPocket}>
      <path d="M145 195 300 282 455 195V434H145Z" fill={paint(a, 'stock')} stroke={a.foil} />
      <path d="M145 195 300 282 455 195M154 427l146-145 146 145" fill="none" stroke={a.foil} strokeOpacity=".65" />
      <path d="M145 240v194h310V240" fill={paint(a, 'grain')} />
      {a.initial ? <text x="429" y="414" fontSize="15" textAnchor="middle" fontFamily="Georgia,serif" fill={a.foil}>{a.initial}</text> : null}
    </g>
    <g className={styles.moon} style={pivot(300, 276)}>
      <circle cx="300" cy="276" r="18" fill={paint(a, 'metal')} />
      <path d="M306 264a13 13 0 1 0 5 20 12 12 0 0 1-5-20Z" fill={a.stock} />
    </g>
  </>;
}

