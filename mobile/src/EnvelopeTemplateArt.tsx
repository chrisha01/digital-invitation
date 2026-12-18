import { Platform } from 'react-native';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { EnvelopeStyle } from './designer-api';

/** Static, native studies of the web templates' folds and printed details. */
export default function EnvelopeTemplateArt({ id, envelope: e, initial, ink }: {
  id: string; envelope: EnvelopeStyle; initial: string; ink: string;
}) {
  const stock = e.color, lining = e.linerColor, accent = e.linerColor2, foil = e.stampColor;
  const mark = e.showSealInitial !== false ? initial : '';
  const label = (text: string, y: number, size = 12) => <SvgText x="300" y={y} fontSize={size}
    fontFamily={Platform.OS === 'android' ? 'serif' : 'Georgia'} textAnchor="middle" fill={ink}>{text}</SvgText>;
  const lines = (d: string) => <Path d={d} fill="none" stroke={foil} strokeWidth="1.6" strokeOpacity=".65" />;
  const clasp = (x = 300, y = 200) => <G>
    <Circle cx={x} cy={y} r="23" fill={e.sealColor} />
    <Circle cx={x} cy={y} r="18" fill="none" stroke={lining} strokeWidth="1.2" />
    {mark ? <SvgText x={x} y={y + 7} textAnchor="middle" fontSize="22"
      fontFamily={Platform.OS === 'android' ? 'serif' : 'Georgia'} fill={ink}>{mark}</SvgText> : null}
  </G>;
  const doors = (detail: string) => <G>
    <Rect width="300" height="400" fill={stock} />
    <Rect x="300" width="300" height="400" fill={stock} />
    <Path d="M300 0V400" stroke={ink} strokeOpacity=".3" strokeWidth="2" />
    {lines('M20 20h260v360H20z M320 20h260v360H320z')}
    {lines(detail)}
  </G>;
  const foliage = 'M55 370Q150 270 100 85M55 370Q180 335 240 230M545 370Q450 270 500 85M545 370Q420 335 360 230M100 260q-60-4-68-54 55 4 68 54Zm22-70q-4-55 43-78 8 53-43 78Zm378 70q60-4 68-54-55 4-68 54Zm-22-70q4-55-43-78-8 53 43 78Z';
  let art;
  switch (id) {
    case 'opera-gatefold':
      art = <>{doors('M30 95q125-128 250 0M320 95q125-128 250 0M30 305q125 128 250 0M320 305q125 128 250 0')}{clasp()}</>;
      break;
    case 'secret-garden':
    case 'botanical-banquet':
      art = <>{doors(foliage)}{clasp()}</>;
      break;
    case 'vellum-belly-band':
      art = <><Rect width="600" height="400" fill={lining} />{lines(foliage)}
        <Rect y="145" width="600" height="110" fill={stock} fillOpacity=".93" />
        {lines('M0 152h600M0 247h600')}{label('GATHERED WITH LOVE', 190)}{clasp(300, 218)}</>;
      break;
    case 'square-mailer':
      art = <><Rect width="600" height="400" fill={lining} />
        <Path d="M0 20L300 210 0 390Z M600 20L300 210 600 390Z" fill={stock} />
        <Path d="M0 130L300 310 600 130V400H0Z M0 0H600V56L300 228 0 56Z" fill={stock} />
        {lines('M0 130l300 180 300-180M12 8l288 164L588 8')}</>;
      break;
    case 'silk-veil':
    case 'satin-ribbon-keepsake':
      art = <><Rect width="600" height="400" fill={stock} />
        <Path d="M0 0L300 200 0 400Z M600 0L300 200 600 400Z" fill={lining} fillOpacity=".5" />
        <Rect x="265" width="70" height="400" fill={lining} /><Rect y="168" width="600" height="64" fill={lining} />
        {lines('M270 0v400M330 0v400M0 173h600M0 227h600')}
        <Path d="M300 200C185 98 152 154 206 196c29 22 61 20 94 4Zm0 0c115-102 148-46 94-4-29 22-61 20-94 4Z"
          fill={lining} stroke={accent} strokeWidth="2" /><Circle cx="300" cy="200" r="13" fill={e.sealColor} /></>;
      break;
    case 'bunny-post':
      art = <><Rect width="600" height="400" fill={lining} />
        {[155, 445].map((x, i) => <G key={x} transform={'translate(' + x + ' 0) rotate(' + (i ? 10 : -10) + ' 0 170)'}>
          <Path d="M0 185C-35 138-52 48-18 10c8-19 28-19 36 0 34 76 17 128-18 175Z" fill={stock} stroke={accent} strokeWidth="2" />
          <Path d="M0 150C-25 98-30 34-10 22c5-10 15-10 20 0 20 55 15 85-10 128Z" fill={accent} fillOpacity=".5" />
        </G>)}
        <Path d="M0 132L300 312 600 132V400H0Z" fill={stock} />{lines('M0 132l300 180 300-180')}{clasp(300, 300)}</>;
      break;
    case 'origami-star':
    case 'star-mail':
    case 'sculpture-lock':
      art = <><Rect width="600" height="400" fill={lining} />
        <Path d="M0 0L300 200 0 400Z M600 0L300 200 600 400Z" fill={stock} />
        <Path d="M0 0H600L300 200Z" fill={stock} fillOpacity=".88" />
        <Path d="M0 400H600L300 200Z" fill={stock} fillOpacity=".95" />
        {lines('M0 0l300 200L600 0M0 400l300-200 300 200')}
        {id === 'sculpture-lock' ? <Rect x="279" y="178" width="42" height="44" fill={e.sealColor} /> : clasp()}</>;
      break;
    case 'heirloom-folio':
    case 'saltwater-folio':
    case 'moonrise-correspondence':
      art = <><Rect width="600" height="400" fill={stock} /><Rect x="26" width="13" height="400" fill={accent} fillOpacity=".24" />
        {lines('M48 16h530v368H48z')}
        {id === 'saltwater-folio' ? lines('M45 260q80-30 160 0t160 0 160 0M45 290q80-30 160 0t160 0 160 0M45 320q80-30 160 0t160 0 160 0') : null}
        {label(id === 'heirloom-folio' ? 'GATHERLY · PRIVATE CORRESPONDENCE' : id === 'saltwater-folio' ? 'THE TIDE & THE TIME' : 'PRIVATE CORRESPONDENCE', 95)}
        {label(initial, 205, 66)}{lines('M230 228h140')}{label(id === 'heirloom-folio' ? 'HAND PRESSED COTTON' : 'A CORRESPONDENCE', 263, 10)}</>;
      break;
    case 'celestial-aperture':
    case 'epoque-lace':
      art = <><Rect width="600" height="400" fill={stock} />
        {lines('M18 18h564v364H18z M35 35h530v330H35z')}
        <Circle cx="300" cy="200" r="115" fill={lining} fillOpacity=".35" stroke={foil} strokeWidth="2" />
        <Circle cx="300" cy="200" r="99" fill="none" stroke={foil} strokeWidth="1.4" />
        {id === 'epoque-lace' ? Array.from({ length: 18 }, (_, i) => <Path key={i} d="M300 76q-13 12 0 24q13-12 0-24Z"
          transform={'rotate(' + i * 20 + ' 300 200)'} fill="none" stroke={foil} strokeWidth="1.4" />) : lines('M70 200h110M420 200h110M300 48v30M300 322v30')}
        {label(initial, 222, 48)}</>;
      break;
    case 'diwali-lantern':
    case 'spring-petal-fold':
      art = <><Rect width="600" height="400" fill={stock} />
        {Array.from({ length: 8 }, (_, i) => <Path key={i} d="M300 190C242 130 265 70 300 35c35 35 58 95 0 155Z"
          transform={'rotate(' + i * 45 + ' 300 200)'} fill={lining} fillOpacity=".54" stroke={accent} strokeWidth="1.5" />)}
        <Circle cx="300" cy="200" r="25" fill={e.sealColor} /></>;
      break;
    case 'lunar-red-packet':
    case 'diploma-scroll':
    case 'postmark-letter':
    case 'picture-house':
    case 'picnic-pocket':
    case 'little-sprout-packet':
      art = <><Rect width="600" height="400" fill={stock} />
        {lines('M18 18h564v364H18z')}
        {id === 'diploma-scroll' ? <><Rect x="105" y="30" width="390" height="340" rx="24" fill={lining} />
          <Rect x="265" y="30" width="70" height="340" fill={e.sealColor} />{clasp()}</>
          : id === 'picnic-pocket' ? <><Path d="M0 0h600v74L300 278 0 74Z" fill={lining} />{lines('M52 60l248 167 248-167')}{clasp()}</>
          : id === 'little-sprout-packet' ? <><Path d="M0 0h600L300 230Z M0 134l300 174 300-174v266H0Z" fill={lining} />
            {lines('M300 284v-104m0 62c-42-40-76-38-100-17 29 28 62 32 100 17Zm0-38c38-37 70-35 94-18-25 28-57 34-94 18Z')}</>
          : <><Rect x="75" y="65" width="450" height="270" fill={lining} fillOpacity=".55" />{label(id === 'picture-house' ? 'GATHERLY PICTURE HOUSE' : id === 'postmark-letter' ? 'GATHERLY POST' : 'GATHER IN GOOD FORTUNE', 110)}
            {label(initial, 217, 58)}{lines('M205 242h190')}</>}</>;
      break;
    case 'eid-accordion':
    case 'citrus-postcard-picnic':
      art = <>{doors('M40 360V170a110 110 0 0 1 220 0v190M340 360V170a110 110 0 0 1 220 0v190')}{clasp()}</>;
      break;
    case 'wonderland-theatre':
      art = <><Rect width="600" height="400" fill={lining} />
        <Path d="M0 0h180Q135 180 0 400Z M600 0H420q45 180 180 400Z M0 0h600v60Q300 115 0 60Z" fill={stock} />
        {lines('M20 0q125 150-10 360M580 0q-125 150 10 360')}{label('TONIGHT’S STORY', 145)}{label(initial, 215, 48)}</>;
      break;
    case 'halloween-window':
      art = <><Rect width="600" height="400" fill={stock} />
        <Path d="M188 330V164a112 112 0 0 1 224 0v166Z" fill={lining} stroke={foil} strokeWidth="2" />
        <Circle cx="300" cy="96" r="27" fill={accent} />{clasp(300, 285)}</>;
      break;
    case 'botanical-romance':
      art = <><Rect width="600" height="400" fill={lining} />
        <Path d="M0 0L300 190 0 400Z M600 0L300 190 600 400Z M0 188l300 132 300-132v212H0Z M0 0h600v215Q300 89 0 215Z" fill={stock} />
        {lines(foliage)}{e.seal !== 'none' ? clasp(300, 168) : null}</>;
      break;
    default:
      art = <><Rect width="600" height="400" fill={stock} />{lines('M0 0l300 190L600 0M0 400l300-200 300 200')}{clasp()}</>;
  }
  return <G transform="scale(.833333 .875)">{art}</G>;
}
