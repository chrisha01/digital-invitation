import { type Art, paint, pivot } from './scene-art';
import styles from './scene.module.css';

/** Two rigid, independently hinged doors. Each face carries its half of the lock. */
function Door({ a, right }: { a: Art; right: boolean }) {
  const x = right ? 300 : 145;
  return <div className={right ? styles.doorRight : styles.doorLeft}>
    <div className={styles.doorFace}>
      <svg viewBox={`${x} 54 155 380`} preserveAspectRatio="none" aria-hidden="true">
        <rect x={x} y="54" width="155" height="380" rx="4" fill={paint(a, 'stock')} />
        <path d={`M${x} 54h155l-7 9H${x+7}Z`} fill={paint(a, 'metal')} />
        <path d={`M${x} 54l7 9v362l-7 9Z`} fill="#17231f" opacity=".65" />
        <path d={`M${x} 434l7-9h141l7 9Z`} fill="#101915" opacity=".75" />
        <rect x={x+7} y="63" width="141" height="362" rx="2" fill={paint(a, 'stock')} stroke={a.foil} strokeWidth="1.6" />
        <rect x={x+10} y="66" width="135" height="356" fill={paint(a, 'brushed')} />
        <rect x={x+15} y="76" width="125" height="336" fill="none" stroke={a.foil} strokeOpacity=".65" />
        {Array.from({ length: 7 }, (_, i) => <path key={i}
          d={`M${x+21} ${91+i*49}h113m-113 3h113`} stroke={a.foil} strokeOpacity=".22" />)}
        {Array.from({ length: 5 }, (_, i) => <g key={i} transform={`translate(${right ? 448 : 152} ${88+i*77})`}>
          <rect x="-6" y="-12" width="12" height="24" rx="3" fill={paint(a, 'metal')} stroke="#30291d" />
          <path d="M-5-4h10M-5 4h10" stroke="#30291d" strokeWidth="1.5" />
        </g>)}
        {Array.from({ length: 3 }, (_, i) => <g key={i}>
          <rect x={right ? 303 : 281} y={130+i*112} width="16" height="12" rx="2" fill="#17211c" stroke={a.foil} />
          <rect className={right ? styles.boltRight : styles.boltLeft} x={right ? 299 : 287} y={132+i*112}
            width="14" height="8" rx="2" fill={paint(a, 'metal')} />
        </g>)}
        <g>
          <circle cx="300" cy="244" r="40" fill="#17211c" opacity=".6" transform="translate(2 3)" />
          <circle cx="300" cy="244" r="38" fill={paint(a, 'metal')} stroke="#574225" strokeWidth="2" />
          <g className={styles.outerRing}>
            <circle cx="300" cy="244" r="31" fill={a.stock} stroke={a.foil} strokeWidth="2" />
            {Array.from({ length: 16 }, (_, i) => <path key={i} d="M300 214v6" stroke={a.foil}
              strokeWidth="2" transform={`rotate(${i*22.5} 300 244)`} />)}
          </g>
          <g className={styles.innerRing}>
            <circle cx="300" cy="244" r="22" fill={paint(a, 'metal')} stroke="#68502c" />
            <path d="M300 227v34m-17-17h34m-29-12 24 24m0-24-24 24" stroke="#594321" strokeWidth="2" />
            <circle cx="300" cy="244" r="6" fill={a.stock} stroke={a.foil} />
            {a.initial && <text x="300" y="247" textAnchor="middle" fontSize="8" fontFamily="Georgia,serif" fill={a.foil}>{a.initial}</text>}
          </g>
        </g>
      </svg>
    </div>
    <div className={styles.doorBack} />
    <div className={styles.doorEdge} />
  </div>;
}

export default function Vault({ a }: { a: Art }) {
  return <div className={styles.vaultDoors} aria-hidden="true">
    <Door a={a} right={false} /><Door a={a} right />
  </div>;
}
