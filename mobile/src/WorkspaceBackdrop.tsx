import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import type { BackdropStyle } from './designer-api';

/** Native surface treatments corresponding to lib/backdrop.ts. */
export default function WorkspaceBackdrop({ backdrop }: { backdrop: BackdropStyle }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { pattern, color1, color2 } = backdrop;
  let size = 0;
  let marks = null;
  switch (pattern) {
    case 'paper': size = 7; marks = <Circle cx="3" cy="3" r="1" fill={color2} />; break;
    case 'linen': size = 4; marks = <Path d="M0 0H4 M0 0V4" stroke={color2} strokeOpacity={.2} strokeWidth={1} />; break;
    case 'stars': size = 37; marks = <><Circle cx="4" cy="6" r="1" fill={color2} /><Circle cx="23" cy="27" r=".8" fill={color2} opacity={.6} /></>; break;
    case 'confetti': size = 124; marks = <Path d="M8 10l9 3 M34 4l7-3 M62 16l8 6 M92 6l6-1 M110 28l4 8 M16 40l7-5 M46 52l6 2 M74 44l10-1 M100 62l6 3 M6 74l6 6 M36 86l6-2 M64 78l8 4 M88 96l5-5 M112 88l8 2 M20 108l3 7 M52 112l6-1 M82 116l8 5 M108 108l6-3" stroke={color2} strokeWidth={3} strokeLinecap="round" />; break;
    case 'botanical': size = 74; marks = <><Path d="M0 68L74 0 M22 74L74 26" stroke={color2} strokeOpacity={.17} /><Circle cx="10" cy="14" r="1.5" fill={color2} opacity={.25} /></>; break;
    case 'gingham': size = 32; marks = <><Rect x="16" y="0" width="16" height="32" fill={color2} opacity={.14} /><Rect x="0" y="16" width="32" height="16" fill={color2} opacity={.14} /></>; break;
    case 'arches': size = 96; marks = <Path d="M0 86Q0 18 48 18T96 86 M12 86Q12 34 48 34T84 86 M24 86Q24 50 48 50T72 86 M36 86Q36 66 48 66T60 86" fill="none" stroke={color2} strokeOpacity={.28} />; break;
    case 'ribbons': size = 48; marks = <Path d="M-12 0L36 48 M36 0L84 48" stroke={color2} strokeOpacity={.19} strokeWidth={4} />; break;
    case 'marble': size = 88; marks = <Path d="M-30 0L58 88 M58 0L146 88" stroke={color2} strokeOpacity={.14} strokeWidth={1.5} />; break;
  }
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 320 420" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={'g' + id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={color1} /><Stop offset="1" stopColor={color2} /></LinearGradient>
        {size ? <Pattern id={'p' + id} width={size} height={pattern === 'arches' ? 86 : size} patternUnits="userSpaceOnUse">{marks}</Pattern> : null}
      </Defs>
      <Rect width="320" height="420" fill={pattern === 'gradient' ? `url(#g${id})` : color1} />
      {pattern === 'sunburst' ? Array.from({ length: 26 }, (_, i) => {
        const angle = i * Math.PI / 13;
        const end = angle + Math.PI / 30;
        return <Path key={i} d={`M160 -70L${160 + Math.cos(angle) * 700} ${-70 + Math.sin(angle) * 700}L${160 + Math.cos(end) * 700} ${-70 + Math.sin(end) * 700}Z`} fill={color2} />;
      }) : null}
      {size ? <Rect width="320" height="420" fill={`url(#p${id})`} /> : null}
    </Svg>
  </View>;
}
