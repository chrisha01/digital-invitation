import type { CSSProperties } from 'react';
import { shade } from '@/lib/color';
import type { ImmersiveId } from './scene-types';

export type Art = { id: string; stock: string; lining: string; foil: string; initial: string };
type PieceStyle = CSSProperties & { '--pivot'?: string; '--delay'?: string };
export const pivot = (x: number, y: number, delay = 0): PieceStyle => ({
  '--pivot': `${x}px ${y}px`, '--delay': `${delay}ms`,
});
export const paint = (a: Art, part: string) => `url(#${a.id}-${part})`;

export function Materials({ a }: { a: Art }) {
  return <defs>
    <linearGradient id={`${a.id}-metal`} x2=".8" y2="1">
      <stop stopColor={shade(a.foil, .28)} /><stop offset=".36" stopColor={a.foil} />
      <stop offset=".72" stopColor={shade(a.foil, -.16)} /><stop offset="1" stopColor={shade(a.foil, .13)} />
    </linearGradient>
    <linearGradient id={`${a.id}-stock`} x2=".9" y2="1">
      <stop stopColor={shade(a.stock, .12)} /><stop offset=".46" stopColor={a.stock} />
      <stop offset="1" stopColor={shade(a.stock, -.12)} />
    </linearGradient>
    <linearGradient id={`${a.id}-lining`} x2=".8" y2="1">
      <stop stopColor={shade(a.lining, .1)} /><stop offset="1" stopColor={shade(a.lining, -.12)} />
    </linearGradient>
    <linearGradient id={`${a.id}-petal`} x2=".7" y2="1">
      <stop stopColor={shade(a.stock, .18)} /><stop offset=".5" stopColor={shade(a.stock, .06)} />
      <stop offset="1" stopColor={shade(a.stock, -.08)} />
    </linearGradient>
    <pattern id={`${a.id}-grain`} width="7" height="6" patternUnits="userSpaceOnUse">
      <path d="M0 1h4M3 4h4" stroke="#fff" strokeOpacity=".12" strokeWidth=".55" />
      <path d="M1 3h2M5 5h2" stroke="#201911" strokeOpacity=".12" strokeWidth=".55" />
    </pattern>
    <pattern id={`${a.id}-brushed`} width="83" height="13" patternUnits="userSpaceOnUse">
      <path d="M0 1h65M24 4h59M0 7h43M12 10h68" stroke="#fff" strokeOpacity=".11" strokeWidth=".55" />
      <path d="M8 3h53M0 8h74M39 12h44" stroke="#101812" strokeOpacity=".18" strokeWidth=".7" />
    </pattern>
    <radialGradient id={`${a.id}-warm`} cx=".5" cy=".3" r=".8">
      <stop stopColor="#ffe5a6" /><stop offset=".55" stopColor="#b58b4b" /><stop offset="1" stopColor="#4b3922" />
    </radialGradient>
    <pattern id={`${a.id}-wood`} width="52" height="18" patternUnits="userSpaceOnUse">
      <path d="M-5 3Q8 0 21 4T55 3M-4 9Q10 5 25 10T55 8M-5 15Q12 11 31 15T56 14"
        fill="none" stroke="#462512" strokeOpacity=".32" strokeWidth="1" />
      <path d="M0 6Q18 3 37 7T56 6M0 17Q20 14 52 17" fill="none" stroke="#fff1cb" strokeOpacity=".3" />
    </pattern>
    <linearGradient id={`${a.id}-ice`} x2="1" y2="1">
      <stop stopColor="#f5fbff" /><stop offset=".28" stopColor={a.stock} />
      <stop offset=".58" stopColor="#e5dfe9" /><stop offset="1" stopColor={a.lining} />
    </linearGradient>
  </defs>;
}

export function Frame({ a, kind }: { a: Art; kind: ImmersiveId }) {
  const wood = kind === 'immersive-japanese-puzzle';
  const vault = kind === 'immersive-imperial-vault';
  if (vault) return <g>
    <rect x="132" y="46" width="337" height="407" rx="16" fill="#101812" opacity=".32" />
    <rect x="138" y="42" width="324" height="402" rx="14" fill={paint(a,'metal')} />
    <rect x="142" y="47" width="316" height="392" rx="11" fill={paint(a,'stock')} stroke="#17221b" strokeWidth="3" />
    <rect x="145" y="51" width="310" height="384" rx="8" fill={paint(a,'brushed')} stroke={a.foil} strokeWidth="1.5" />
    <rect x="150" y="58" width="300" height="372" rx="5" fill="#32271b" stroke={a.foil} strokeWidth="3" />
    <rect x="155" y="64" width="290" height="360" rx="3" fill={paint(a,'lining')} />
    <rect data-vault-light="" x="155" y="64" width="290" height="360" rx="3" fill={paint(a,'warm')} />
    <path d="M150 58l7 8v356l-7 8m300-372-7 8v356l7 8" fill="none" stroke={a.foil} strokeOpacity=".65" strokeWidth="2" />
  </g>;
  if (kind === 'immersive-crystal-chamber') return <g>
    <path d="M129 103 188 37h224l59 66v286l-59 62H188l-59-62Z" fill={paint(a,'ice')} stroke="#eff7fa" strokeWidth="3" />
    <path d="M139 109 195 47h210l55 62v272l-55 59H195l-56-59Z" fill={paint(a,'lining')} stroke={a.foil} />
    <path d="M129 103l10 6m49-72 7 10m217-10-7 10m66 56-11 6m11 280-11-8m-48 70-7-11m-217 11 7-11m-66-51 10-8"
      stroke="#fff" strokeOpacity=".8" strokeWidth="2" />
  </g>;
  if (kind === 'immersive-grand-theatre') return <g>
    <path d="M125 82 150 43h300l25 39v359l-16 12H141l-16-12Z" fill={paint(a,'stock')} stroke={a.foil} strokeWidth="3" />
    <path d="M140 92q160-100 320 0v342H140Z" fill={paint(a,'lining')} stroke={a.foil} strokeWidth="3" />
    {[130,456].map(x => <g key={x} fill={paint(a,'metal')}>
      <rect x={x} y="87" width="14" height="342" />
      {[0,4,8].map(dx => <path key={dx} d={`M${x+3+dx} 101v315`} stroke="#6b482b" strokeOpacity=".6" />)}
      <path d={`M${x-4} 81h22v10h-22Zm0 344h22v12h-22Z`} />
    </g>)}
    <path d="M137 78q163-78 326 0M147 66q153-65 306 0" fill="none" stroke={a.foil} strokeWidth="2" />
  </g>;
  if (kind === 'immersive-secret-garden') return <g>
    <path d="M130 87q12-7 21-28 22 1 39-13 27 6 52-5 29 5 58-2 29 7 58 2 25 11 52 5 17 14 39 13 9 21 21 28l-3 326q-14 9-21 26-31-1-51 9-28-4-54 3-41-4-70 0-26-7-54-3-20-10-51-9-7-17-21-26Z"
      fill={paint(a,'stock')} stroke={a.foil} strokeWidth="2" />
    <rect x="144" y="52" width="312" height="380" rx="24" fill={paint(a,'lining')} stroke={a.foil} />
    {[137,463].map(x => <path key={x} d={`M${x} 100q-7 75 0 150t0 150`} stroke={a.foil} strokeWidth="2" fill="none" />)}
    {[158,442].map((x, side) => <g key={x} fill={a.stock} stroke={a.foil} strokeWidth=".8">
      <path d={`M${x} 80q${side ? -5 : 5} 95 0 160t0 165`} fill="none" />
      {Array.from({length:9}, (_, i) => <path key={i}
        d={`M${x} ${99+i*34}q${side ? -13 : 13} -3 ${side ? -10 : 10} -16q${side ? 12 : -12} 5 0 16Z`} />)}
    </g>)}
  </g>;
  if (kind === 'immersive-celestial-letter') return <g>
    <path d="M139 53 452 46l9 388-313 9Z" fill={paint(a,'stock')} stroke={a.foil} strokeWidth="2" />
    <path d="M147 58h306v375H147Z" fill={paint(a,'lining')} stroke={a.foil} />
    <path d="M152 66h296v359H152Z" fill={paint(a,'grain')} stroke={a.foil} strokeOpacity=".5" />
  </g>;
  return <g>
    <rect x="136" y="49" width="328" height="403" rx={vault ? 15 : 5} fill="#201810" opacity=".18" />
    <rect x="140" y="44" width="320" height="400" rx={vault ? 13 : 4} fill={paint(a, 'stock')} />
    <rect x="147" y="51" width="306" height="386" rx="3" fill={paint(a, 'lining')} stroke={a.foil} strokeWidth="1.5" />
    <rect x="154" y="58" width="292" height="372" rx="2" fill={paint(a, 'lining')} stroke={a.foil} strokeOpacity=".6" />
    <rect x="140" y="44" width="320" height="400" rx="4" fill={paint(a, wood ? 'wood' : 'grain')} />
  </g>;
}

