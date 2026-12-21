import { type Art, paint, pivot } from './scene-art';
import styles from './scene.module.css';

export default function Theatre({ a }: { a: Art }) {
  const curtain = (right: boolean) => {
    const x = right ? 300 : 145;
    return <g className={right ? styles.curtainRight : styles.curtainLeft} style={pivot(right ? 455 : 145, 75)}>
      <path d={`M${x} 70h155v357q-18-6-39 0t-39 0-39 0-38 0Z`} fill={paint(a,'stock')} />
      {Array.from({length:10}, (_,i) => <path key={i}
        d={`M${x+i*15.5} 72q-7 92 0 177t-1 176h9q-5-90 0-177t0-176Z`}
        fill={i%2 ? '#260e19' : '#e49890'} opacity={i%2 ? '.45' : '.18'} />)}
      <path d={`M${x+2} 424q20-6 39 0t39 0 39 0 35 0`} stroke={a.foil} strokeWidth="2" fill="none" />
    </g>;
  };
  return <>
    {curtain(false)}{curtain(true)}
    <g className={styles.valance} style={pivot(300, 58)}>
      <path d="M145 58h310v40q-20 35-52 9-24 29-52 2-25 27-51 0-26 27-51 0-28 27-52-2-32 26-52-9Z"
        fill={paint(a,'stock')} stroke={a.foil} strokeWidth="2" />
      <path d="M149 91q22 30 48 9 26 25 53 2 25 25 50 0 25 25 50 0 27 23 53-2 26 21 48-9"
        fill="none" stroke={a.foil} strokeWidth="1.4" />
    </g>
    <g className={styles.medallion} style={pivot(300,245)}>
      <circle cx="300" cy="245" r="23" fill={paint(a,'metal')} stroke="#6b4825" />
      {a.initial ? <text x="300" y="251" textAnchor="middle" fontSize="19" fontFamily="Georgia,serif" fill={a.stock}>{a.initial}</text>
        : <path d="m300 228 4 12 12 5-12 4-4 13-4-13-12-4 12-5Z" fill={a.stock} />}
    </g>
    <g fill={paint(a,'metal')}>
      {Array.from({length:12}, (_,i) => <circle key={i} cx={159+i*25.5} cy="438" r="3" />)}
    </g>
  </>;
}

