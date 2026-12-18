import Svg, { Path, Circle, Ellipse, Rect, G } from 'react-native-svg';

// Native adaptation of the original Gatherly artwork in lib/motifs.tsx.

export type MotifId =
  | 'arch'
  | 'trellis'
  | 'deco'
  | 'rule'
  | 'terrazzo'
  | 'bloom'
  | 'frame'
  | 'sun'
  | 'balloons'
  | 'bunting'
  | 'candles'
  | 'stars'
  | 'rings'
  | 'mobile'
  | 'fir'
  | 'tree'
  | 'forest'
  | 'fireworks'
  | 'tassel'
  | 'coupe'
  | 'branch'
  | 'wheat'
  | 'key'
  | 'dove'
  | 'hearts';

/** A four-point star, used from a handful of places in the birthday artwork. */
const STAR = 'M0 -1 L0.22 -0.22 L1 0 L0.22 0.22 L0 1 L-0.22 0.22 L-1 0 L-0.22 -0.22 Z';

/**
 * Ten evenly spaced directions, written out rather than computed: trig results
 * can differ in the last digit between the server and the browser, which React
 * reports as a hydration mismatch.
 */
const RAYS: [number, number][] = [
  [1, 0],
  [0.809, 0.588],
  [0.309, 0.951],
  [-0.309, 0.951],
  [-0.809, 0.588],
  [-1, 0],
  [-0.809, -0.588],
  [-0.309, -0.951],
  [0.309, -0.951],
  [0.809, -0.588],
];


/** Original decorative artwork — drawn for this project, not copied from any stationery design. */
export function Motif({ id, ink, accent }: { id: string; ink: string; accent: string }) {
  switch (id) {
    case 'arch':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <Path d="M150 500V260a100 100 0 0 1 200 0v240" fill="none" stroke={ink} strokeWidth={1.4} opacity={0.55} />
          <Path d="M168 500V262a82 82 0 0 1 164 0v238" fill="none" stroke={ink} strokeWidth={0.8} opacity={0.35} />
          <Circle cx="250" cy="142" r="3.2" fill={accent} />
          <Path d="M120 512h260" stroke={ink} strokeWidth={0.8} opacity={0.35} />
        </Svg>
      );
    case 'trellis':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1.1} opacity={0.5}>
            <Path d="M28 700V120" />
            <Path d="M472 700V120" />
            <Path d="M28 210c40 6 60 26 66 66" />
            <Path d="M472 210c-40 6-60 26-66 66" />
            <Path d="M28 380c40 6 60 26 66 66" />
            <Path d="M472 380c-40 6-60 26-66 66" />
          </G>
          <G fill={accent} opacity={0.7}>
            <Circle cx="94" cy="276" r="4" />
            <Circle cx="406" cy="276" r="4" />
            <Circle cx="94" cy="446" r="4" />
            <Circle cx="406" cy="446" r="4" />
          </G>
        </Svg>
      );
    case 'deco':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={accent} strokeWidth={1.2} opacity={0.85}>
            <Path d="M250 78v-38M210 78l-18-34M290 78l18-34M172 82l-32-26M328 82l32-26M140 92l-40-12M360 92l40-12" />
            <Path d="M250 622v38M210 622l-18 34M290 622l18 34M172 618l-32 26M328 618l32 26M140 608l-40 12M360 608l40 12" />
          </G>
          <Rect x="34" y="34" width="432" height="632" fill="none" stroke={accent} strokeWidth={0.8} opacity={0.5} />
        </Svg>
      );
    case 'rule':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G stroke={ink} opacity={0.5} fill="none">
            <Path d="M150 92h200" strokeWidth={0.9} />
            <Path d="M150 620h200" strokeWidth={0.9} />
          </G>
          <Path d="M250 84l6 8-6 8-6-8z" fill={accent} />
          <Path d="M250 612l6 8-6 8-6-8z" fill={accent} />
        </Svg>
      );
    case 'terrazzo':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G opacity={0.55}>
            <Circle cx="74" cy="96" r="9" fill={accent} />
            <Circle cx="418" cy="128" r="5" fill={ink} />
            <Circle cx="60" cy="300" r="4" fill={ink} />
            <Circle cx="446" cy="360" r="8" fill={accent} />
            <Circle cx="96" cy="552" r="6" fill={accent} />
            <Circle cx="404" cy="596" r="4" fill={ink} />
            <Path d="M392 236l14 8-6 15z" fill={ink} opacity={0.5} />
            <Path d="M86 440l16 4-4 14z" fill={accent} />
            <Circle cx="250" cy="656" r="3" fill={ink} />
            <Circle cx="250" cy="44" r="3" fill={ink} />
          </G>
        </Svg>
      );
    case 'bloom':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1.1} opacity={0.6}>
            <Path d="M68 656c0-70 22-118 54-152" />
            <Path d="M96 570c-22-8-32-28-26-46 20 2 32 20 26 46z" />
            <Path d="M110 546c22-10 32-30 24-48-20 4-30 22-24 48z" />
            <Circle cx="122" cy="498" r="15" />
            <Circle cx="122" cy="498" r="7" fill={accent} stroke="none" opacity={0.8} />
          </G>
          <G fill="none" stroke={ink} strokeWidth={1} opacity={0.45}>
            <Path d="M432 44c0 60-16 98-44 126" />
            <Circle cx="388" cy="176" r="11" />
          </G>
        </Svg>
      );
    case 'frame':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <Rect x="28" y="28" width="444" height="644" fill="none" stroke={ink} strokeWidth={1.2} opacity={0.55} />
          <Rect x="36" y="36" width="428" height="628" fill="none" stroke={ink} strokeWidth={0.6} opacity={0.35} />
          <G fill={accent} opacity={0.9}>
            <Circle cx="28" cy="28" r="3" />
            <Circle cx="472" cy="28" r="3" />
            <Circle cx="28" cy="672" r="3" />
            <Circle cx="472" cy="672" r="3" />
          </G>
        </Svg>
      );
    case 'sun':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <Circle cx="250" cy="196" r="126" fill={accent} opacity={0.22} />
          <Circle cx="250" cy="196" r="126" fill="none" stroke={accent} strokeWidth={0.9} opacity={0.55} />
          <Path d="M60 470h380" stroke={ink} strokeWidth={0.8} opacity={0.25} />
          <Path d="M104 250c60-34 232-34 292 0" fill="none" stroke={ink} strokeWidth={0.7} opacity={0.2} />
        </Svg>
      );
    case 'balloons':
      // A small bunch escaping the top corner, strings trailing, one lost on the way.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill={accent} fillOpacity={0.18} stroke={ink} strokeWidth={1.2} opacity={0.6}>
            <Ellipse cx="424" cy="132" rx="29" ry="35" />
            <Ellipse cx="470" cy="180" rx="23" ry="28" />
            <Ellipse cx="384" cy="190" rx="25" ry="30" />
          </G>
          <G fill={ink} opacity={0.5}>
            <Path d="M420 165l4 7h-8z" />
            <Path d="M466 206l4 6h-8z" />
            <Path d="M380 218l4 6h-8z" />
          </G>
          <G fill="none" stroke={ink} strokeWidth={0.9} opacity={0.4}>
            <Path d="M424 172c-10 42-18 76-26 110" />
            <Path d="M470 212c-6 30-10 58-16 84" />
            <Path d="M384 224c-4 26-6 50-4 72" />
          </G>
          <Circle cx="74" cy="630" r="15" fill={accent} fillOpacity={0.22} stroke={ink} strokeWidth={1} opacity={0.5} />
          <Path d="M74 645c2 18 4 30 6 42" fill="none" stroke={ink} strokeWidth={0.8} opacity={0.35} />
        </Svg>
      );
    case 'bunting':
      // Two strings of pennants, sagging across the top third.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <Path d="M0 74c84 46 166 46 250 8 84 38 166 38 250-8" fill="none" stroke={ink} strokeWidth={1} opacity={0.45} />
          <G fill={accent} fillOpacity={0.16} stroke={ink} strokeWidth={1} opacity={0.55}>
            {[
              [60, 87],
              [110, 97],
              [160, 104],
              [210, 109],
              [260, 110],
              [310, 107],
              [360, 102],
              [410, 93],
              [460, 83],
            ].map(([x, y]) => (
              <Path key={x} d={`M${x - 13} ${y}H${x + 13}L${x} ${y + 32}Z`} />
            ))}
          </G>
          <G fill={ink} opacity={0.4}>
            <Circle cx="96" cy="652" r="3" />
            <Circle cx="404" cy="652" r="3" />
          </G>
          <G fill={accent} opacity={0.6}>
            <Circle cx="60" cy="648" r="2.4" />
            <Circle cx="440" cy="648" r="2.4" />
          </G>
        </Svg>
      );
    case 'candles':
      // Two tapers framing the card, each with a soft halo.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1.2} opacity={0.5}>
            <Path d="M26 700V486h16v214" />
            <Path d="M458 700V540h16v160" />
          </G>
          <G fill={accent}>
            <Circle cx="34" cy="466" r="30" opacity={0.1} />
            <Ellipse cx="34" cy="470" rx="5.5" ry="10" opacity={0.85} />
            <Circle cx="466" cy="522" r="26" opacity={0.1} />
            <Ellipse cx="466" cy="526" rx="5" ry="9" opacity={0.85} />
          </G>
        </Svg>
      );
    case 'stars':
      // Scattered four-point stars, heavier in the corners so the middle stays clear.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill={accent} opacity={0.8}>
            {[
              [86, 108, 11],
              [148, 74, 6],
              [414, 148, 8],
              [456, 96, 5],
              [104, 596, 7],
              [64, 640, 4],
              [402, 580, 12],
              [446, 632, 6],
              [250, 48, 5],
            ].map(([x, y, r]) => (
              <Path key={`${x}-${y}`} d={STAR} transform={`translate(${x} ${y}) scale(${r})`} />
            ))}
          </G>
          <G fill="none" stroke={ink} strokeWidth={0.8} opacity={0.28}>
            <Path d="M214 148h72" />
            <Path d="M230 136h40" opacity={0.7} />
            <Path d="M214 560h72" />
            <Path d="M230 572h40" opacity={0.7} />
          </G>
        </Svg>
      );
    case 'rings':
      // Two wedding bands resting in the bottom corner, with one glint of gold.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1.2} opacity={0.5}>
            <Circle cx="84" cy="626" r="23" />
            <Circle cx="114" cy="620" r="20" />
          </G>
          <Circle cx="126" cy="598" r="2.4" fill={accent} opacity={0.85} />
          <Path d="M48 664h132" stroke={ink} strokeWidth={0.7} opacity={0.25} />
        </Svg>
      );
    case 'mobile':
      // A nursery mobile hung from the top corner.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <Path d="M296 62c62 20 106 20 164-2" fill="none" stroke={ink} strokeWidth={0.9} opacity={0.4} />
          <G fill="none" stroke={ink} strokeWidth={0.8} opacity={0.35}>
            <Path d="M334 78v86" />
            <Path d="M402 88v130" />
            <Path d="M456 70v64" />
          </G>
          <G fill={accent} fillOpacity={0.2} stroke={ink} strokeWidth={1.1} opacity={0.6}>
            <Circle cx="334" cy="184" r="13" />
            <Path d="M402 200l14 22h-28z" />
            <Circle cx="456" cy="148" r="10" />
          </G>
          <G fill={accent} opacity={0.7}>
            <Path d={STAR} transform="translate(372 250) scale(4)" />
            <Path d={STAR} transform="translate(464 236) scale(3)" />
          </G>
        </Svg>
      );
    case 'fir':
      // A fir branch down the left margin, needles paired along the stem.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <Path d="M78 700C92 566 96 430 88 296 84 214 76 150 66 100" fill="none" stroke={ink} strokeWidth={1.1} opacity={0.5} />
          <G fill="none" stroke={ink} strokeWidth={0.9} opacity={0.4}>
            {[180, 250, 320, 390, 460, 530, 600].map((y, i) => (
              <G key={y}>
                <Path d={`M${86 - i * 1.6} ${y}l-28-15`} />
                <Path d={`M${86 - i * 1.6} ${y}l26-17`} />
              </G>
            ))}
          </G>
          <G fill={accent} opacity={0.75}>
            <Path d={STAR} transform="translate(420 96) scale(6)" />
            <Path d={STAR} transform="translate(452 168) scale(4)" />
            <Path d={STAR} transform="translate(398 214) scale(3)" />
          </G>
        </Svg>
      );
    case 'tree':
      // A whole fir as a background watermark: tiers, a star and a few baubles.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill={ink} fillOpacity={0.09} stroke={ink} strokeWidth={1.5} strokeOpacity={0.4}>
            <Path d="M250 142l108 168H142z" />
            <Path d="M250 236l150 196H100z" />
            <Path d="M250 344l196 228H54z" />
            <Path d="M232 566h36v58h-36z" />
          </G>
          <Path d={STAR} transform="translate(250 126) scale(13)" fill={accent} opacity={0.95} />
          <G fill="none" stroke={ink} strokeWidth={0.9} opacity={0.22}>
            <Path d="M160 300q90 26 180 0" />
            <Path d="M116 424q134 34 268 0" />
            <Path d="M74 556q176 40 352 0" />
          </G>
          <G fill={accent}>
            <Circle cx="176" cy="288" r="4.5" opacity="0.9" />
            <Circle cx="324" cy="286" r="4" opacity="0.9" />
            <Circle cx="140" cy="400" r="5" opacity="0.85" />
            <Circle cx="358" cy="398" r="4.5" opacity="0.85" />
            <Circle cx="206" cy="430" r="3.5" opacity="0.8" />
            <Circle cx="300" cy="452" r="4" opacity="0.8" />
            <Circle cx="110" cy="522" r="5" opacity="0.85" />
            <Circle cx="390" cy="520" r="4.5" opacity="0.85" />
            <Circle cx="190" cy="546" r="4" opacity="0.8" />
            <Circle cx="312" cy="552" r="4.5" opacity="0.8" />
          </G>
          <G fill={ink} opacity="0.35">
            <Circle cx="70" cy="120" r="2.4" />
            <Circle cx="430" cy="150" r="2" />
            <Circle cx="404" cy="90" r="1.8" />
            <Circle cx="96" cy="220" r="1.8" />
            <Circle cx="450" cy="300" r="2.2" />
            <Circle cx="56" cy="380" r="2" />
          </G>
        </Svg>
      );
    case 'forest':
      // A treeline along the bottom edge, snow drifting above it.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill={ink} fillOpacity={0.12} stroke={ink} strokeWidth={1.1} strokeOpacity={0.35}>
            <Path d="M-4 700l58-142 62 142z" />
            <Path d="M92 700l44-96 46 96z" />
            <Path d="M202 700l40-76 42 76z" />
            <Path d="M298 700l46-100 48 100z" />
            <Path d="M368 700l70-152 70 152z" />
          </G>
          <G fill={ink} opacity="0.4">
            <Circle cx="120" cy="500" r="2.2" />
            <Circle cx="196" cy="548" r="1.8" />
            <Circle cx="268" cy="512" r="2" />
            <Circle cx="340" cy="556" r="1.8" />
            <Circle cx="412" cy="500" r="2.2" />
            <Circle cx="66" cy="566" r="1.8" />
            <Circle cx="452" cy="590" r="2" />
          </G>
          <Path d={STAR} transform="translate(96 508) scale(5)" fill={accent} opacity={0.6} />
          <Path d={STAR} transform="translate(404 470) scale(4)" fill={accent} opacity={0.5} />
        </Svg>
      );
    case 'fireworks':
      // Three bursts kept to the corners so the type stays clear.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G stroke={accent} strokeWidth={1} fill="none" opacity={0.75}>
            {[
              [82, 112, 1],
              [424, 158, 0.78],
              [386, 596, 0.55],
            ].map(([cx, cy, scale]) => (
              <G key={`${cx}-${cy}`}>
                {RAYS.map(([cos, sin], i) => {
                  const r1 = 8 * scale;
                  const r2 = (i % 2 ? 30 : 40) * scale;
                  return (
                    <Path
                      key={i}
                      d={`M${cx + cos * r1} ${cy + sin * r1}L${cx + cos * r2} ${cy + sin * r2}`}
                    />
                  );
                })}
              </G>
            ))}
          </G>
          <G fill={ink} opacity={0.35}>
            <Circle cx="150" cy="70" r="2" />
            <Circle cx="460" cy="250" r="2" />
            <Circle cx="320" cy="650" r="2" />
          </G>
        </Svg>
      );
    case 'tassel':
      // A graduation tassel hung from the top margin.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1} opacity={0.45}>
            <Path d="M418 34c-8 44-12 80-12 108" />
          </G>
          <Circle cx="406" cy="150" r="6.5" fill="none" stroke={accent} strokeWidth={1.4} opacity={0.85} />
          <G stroke={accent} strokeWidth={1.1} fill="none" opacity={0.8}>
            {[-14, -9, -4, 0, 4, 9, 14].map((dx) => (
              <Path key={dx} d={`M406 158c${dx / 3} 14 ${dx} 30 ${dx * 1.1} 44`} />
            ))}
          </G>
          <Path d="M392 200c10 4 20 4 30 0" stroke={accent} strokeWidth={1.1} fill="none" opacity={0.8} />
        </Svg>
      );
    case 'coupe':
      // A pair of coupes in the bottom corners.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1.1} opacity={0.45}>
            <Path d="M52 574h86c0 24-19 36-43 36s-43-12-43-36z" />
            <Path d="M95 610v28M74 642h42" />
            <Path d="M368 596h64c0 18-14 27-32 27s-32-9-32-27z" />
            <Path d="M400 623v20M384 647h32" />
          </G>
          <G fill={accent} opacity={0.7}>
            <Circle cx="78" cy="590" r="2" />
            <Circle cx="384" cy="608" r="1.6" />
          </G>
        </Svg>
      );
    case 'branch':
      // A blossom branch rising up the left edge.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <Path d="M52 700C70 596 96 512 138 452" fill="none" stroke={ink} strokeWidth={1.1} opacity={0.45} />
          <G fill="none" stroke={ink} strokeWidth={0.8} opacity={0.35}>
            <Path d="M96 590c22-8 40-6 56 6" />
            <Path d="M116 528c24-4 42 4 54 18" />
          </G>
          <G fill={accent} fillOpacity={0.28} stroke={ink} strokeWidth={0.9} opacity={0.65}>
            <Circle cx="152" cy="596" r="9" />
            <Circle cx="170" cy="546" r="7" />
            <Circle cx="138" cy="452" r="10" />
            <Circle cx="118" cy="500" r="6" />
          </G>
          <G fill={accent} opacity={0.8}>
            <Circle cx="152" cy="596" r="2.6" />
            <Circle cx="138" cy="452" r="3" />
          </G>
        </Svg>
      );
    case 'wheat':
      // Three stalks of wheat standing in the bottom corner.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1} opacity={0.45}>
            <Path d="M66 700C74 600 86 520 104 468" />
            <Path d="M104 700c4-84 12-158 26-204" />
            <Path d="M142 700c0-70-2-134-8-182" />
          </G>
          <G fill="none" stroke={accent} strokeWidth={1.1} opacity={0.8}>
            {[486, 506, 526, 546].map((y, i) => (
              <G key={y}>
                <Path d={`M${102 + i * 2} ${y}l-13 9`} />
                <Path d={`M${106 + i * 2} ${y + 4}l13 9`} />
              </G>
            ))}
            {[520, 540, 560].map((y, i) => (
              <G key={y}>
                <Path d={`M${128 - i * 3} ${y}l-12 8`} />
                <Path d={`M${132 - i * 3} ${y + 4}l12 8`} />
              </G>
            ))}
          </G>
        </Svg>
      );
    case 'key':
      // A door key laid in the bottom corner.
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G transform="rotate(-14 380 606)" fill="none" stroke={ink} strokeWidth={1.2} opacity={0.5}>
            <Circle cx="330" cy="606" r="17" />
            <Circle cx="330" cy="606" r="7" />
            <Path d="M347 606h84" />
            <Path d="M404 606v15M422 606v-13" />
          </G>
          <G fill={accent} opacity={0.7}>
            <Circle cx="300" cy="576" r="2" />
            <Circle cx="452" cy="638" r="1.6" />
          </G>
        </Svg>
      );
    case 'dove':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={ink} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.52}>
            <Path d="M76 222c57-17 111-5 163 32 43-30 94-37 152-20-36 13-65 34-90 63 45-13 88-9 132 9-72 8-132 32-184 76-27 23-61 30-95 19 33-9 58-28 71-55-53 13-104 7-156-15 31 2 58-5 82-20-35-19-59-47-75-89Z" />
            <Path d="M244 254c-8 29-10 57-5 82m-21 33c-14 22-30 37-49 48m56-43c-4 22-11 41-22 57" />
          </G>
          <Path d="M392 252l26-22-4 30" fill={accent} opacity={0.65} />
          <Circle cx="382" cy="244" r="2.5" fill={accent} />
          <G fill="none" stroke={accent} strokeWidth={1} opacity={0.58}>
            <Path d="M94 602h110m-94-13 15 13-15 13m78-13-15 13 15-13" />
          </G>
        </Svg>
      );
    case 'hearts':
      return (
        <Svg width="100%" height="100%" viewBox="0 0 500 700" preserveAspectRatio="xMidYMid meet">
          <G fill="none" stroke={accent} strokeWidth={1.3} opacity={0.72}>
            <Path d="M82 568c-26-20-42-39-42-60 0-31 42-39 59-9 16-30 59-22 59 9 0 22-19 42-76 82Z" />
            <Path d="M358 112c-19-16-31-30-31-47 0-25 34-32 47-7 13-25 47-18 47 7 0 18-15 34-63 66Z" />
            <Path d="M184 624h132m-110-10h88" stroke={ink} opacity={0.42} />
          </G>
          <Path d={STAR} transform="translate(252 132) scale(4)" fill={accent} opacity={0.76} />
        </Svg>
      );
    default:
      return null;
  }
}

export const MOTIFS: { id: MotifId | 'none'; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'arch', label: 'Arch' },
  { id: 'trellis', label: 'Trellis' },
  { id: 'deco', label: 'Deco fan' },
  { id: 'rule', label: 'Rule' },
  { id: 'terrazzo', label: 'Terrazzo' },
  { id: 'bloom', label: 'Bloom' },
  { id: 'frame', label: 'Frame' },
  { id: 'sun', label: 'Sun' },
  { id: 'balloons', label: 'Balloons' },
  { id: 'bunting', label: 'Bunting' },
  { id: 'candles', label: 'Candles' },
  { id: 'stars', label: 'Stars' },
  { id: 'rings', label: 'Rings' },
  { id: 'mobile', label: 'Mobile' },
  { id: 'fir', label: 'Fir' },
  { id: 'tree', label: 'Christmas tree' },
  { id: 'forest', label: 'Treeline' },
  { id: 'fireworks', label: 'Fireworks' },
  { id: 'tassel', label: 'Tassel' },
  { id: 'coupe', label: 'Coupes' },
  { id: 'branch', label: 'Branch' },
  { id: 'wheat', label: 'Wheat' },
  { id: 'key', label: 'Key' },
  { id: 'dove', label: 'Dove' },
  { id: 'hearts', label: 'Hearts' },
];
