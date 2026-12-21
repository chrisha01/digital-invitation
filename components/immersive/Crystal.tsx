import { type Art, paint, pivot } from './scene-art';
import styles from './scene.module.css';

const facets: [number, number][] = [[145,105],[195,58],[405,58],[455,105],[455,384],[405,434],[195,434],[145,384]];
export default function Crystal({ a }: { a: Art }) {
  return <>
    <g className={styles.glint} style={pivot(300,246)}>
      <path d="M145 110 195 58h210l50 52v270l-50 54H195l-50-54Z" fill="#f1f8fc" opacity=".12" />
    </g>
    {facets.map(([x,y], i) => {
      const [nx,ny]=facets[(i+1)%facets.length];
      return <g key={i} className={styles.facet} style={pivot((x+nx)/2,(y+ny)/2, 280+i*65)}>
        <path d={`M300 246L${x} ${y}L${nx} ${ny}Z`} fill={paint(a,'ice')} stroke="#eef7fa" strokeWidth="2" />
        <path d={`M300 246L${x} ${y}L${(x+nx)/2} ${(y+ny)/2}Z`} fill={i%2 ? '#fff' : a.foil} opacity=".22" />
        <path d={`M${x} ${y}L300 246`} stroke="#fff" strokeOpacity=".68" strokeWidth="1" />
      </g>;
    })}
    <g className={styles.gem} style={pivot(300,246)}>
      <path d="m300 220 23 13 0 26-23 13-23-13v-26Z" fill={paint(a,'ice')} stroke={a.foil} strokeWidth="2" />
      <path d="m300 220 10 18-10 34-10-34Zm-23 13 13 5 20 0 13-5" fill="none" stroke="#fff" strokeOpacity=".8" />
      {a.initial ? <text x="300" y="250" textAnchor="middle" fontSize="12" fontFamily="Georgia,serif" fill={a.stock}>{a.initial}</text> : null}
    </g>
  </>;
}

