import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { workspaceTheme as theme } from './workspace-theme';

const c = theme.colors;
const labels = [
  'Design gallery with a stationery design selected.',
  'Card and Envelope tabs above an editable invitation.',
  'Guest list with an Add guest action and reply statuses.',
  'Sharing sheet with a guest link and a reply summary.',
  'Event Page editor with a page preview and visibility setting.',
];

function Label({ x, y, children, size = 11, color = c.ink, serif = false }: {
  x: number; y: number; children: string; size?: number; color?: string; serif?: boolean;
}) {
  return <SvgText x={x} y={y} fontSize={size} fill={color} fontFamily={serif ? 'Georgia' : 'sans-serif'}>{children}</SvgText>;
}

function Lines({ x, y, width = 90 }: { x: number; y: number; width?: number }) {
  return <G stroke={c.lineStrong} strokeWidth={3} strokeLinecap="round">
    <Path d={`M${x} ${y}h${width} M${x} ${y + 9}h${width * .74}`} />
  </G>;
}

function Focus({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return <Rect x={x} y={y} width={w} height={h} rx={7} fill="none" stroke={c.accentText} strokeWidth={2} />;
}

function Stationery({ x, y, w, h, green = false }: { x: number; y: number; w: number; h: number; green?: boolean }) {
  return <G>
    <Rect x={x} y={y} width={w} height={h} rx={2} fill={green ? '#e3e9dd' : '#f5e9d8'} stroke={c.lineStrong} />
    <Path d={`M${x + w * .2} ${y + h * .78}V${y + h * .4}a${w * .3} ${w * .3} 0 0 1 ${w * .6} 0v${h * .38}`}
      fill="none" stroke={green ? '#829478' : c.accent} strokeWidth={1.2} />
    <Path d={`M${x + w * .34} ${y + h * .55}h${w * .32} M${x + w * .4} ${y + h * .64}h${w * .2}`}
      stroke={c.accentText} strokeWidth={1.5} strokeLinecap="round" />
  </G>;
}

function Gallery() {
  return <>
    <Label x={42} y={42} size={14}>Designs</Label>
    <Rect x={42} y={52} width={256} height={20} rx={7} fill={c.paper} stroke={c.line} />
    <Label x={52} y={66} color={c.muted}>Search designs</Label>
    <Rect x={42} y={80} width={120} height={96} rx={8} fill={c.paper} stroke={c.line} />
    <Rect x={177} y={80} width={120} height={96} rx={8} fill={c.paper} stroke={c.line} />
    <Stationery x={72} y={86} w={60} h={66} /><Stationery x={207} y={86} w={60} h={66} green />
    <Label x={63} y={167}>Gilded Arch</Label><Label x={191} y={167}>Garden Trellis</Label>
    <Focus x={42} y={80} w={120} h={96} />
  </>;
}

function Editor() {
  return <>
    <Rect x={38} y={29} width={264} height={32} rx={10} fill={c.paperAlt} />
    <Rect x={43} y={33} width={100} height={24} rx={8} fill={c.ink} />
    <Label x={69} y={49} color={c.surface}>Card</Label><Label x={164} y={49}>Envelope</Label>
    <Stationery x={125} y={69} w={90} h={111} />
    <Focus x={135} y={115} w={70} h={21} />
    <Path d="M220 128l13 7-7 2-3 7z" fill={c.ink} />
    <Label x={45} y={121} color={c.accentText}>Edit text</Label>
    <Path d="M46 129h53l29-5" fill="none" stroke={c.accent} strokeWidth={1.3} />
  </>;
}

function Guests() {
  return <>
    <Label x={42} y={44} size={15}>Guests & access</Label>
    <Rect x={42} y={54} width={105} height={24} rx={12} fill={c.ink} />
    <Label x={54} y={70} color={c.surface}>Add guest</Label><Focus x={40} y={52} w={109} h={28} />
    {[0, 1, 2].map((i) => <G key={i}>
      <Circle cx={54} cy={99 + i * 30} r={9} fill={c.paperAlt} />
      <Label x={72} y={103 + i * 30}>{['Amelia', 'Jordan', 'Sam'][i]}</Label>
      <Label x={231} y={103 + i * 30} color={c.accentText}>{['Going', 'Maybe', 'Pending'][i]}</Label>
      <Path d={`M42 ${113 + i * 30}h254`} stroke={c.line} />
    </G>)}
  </>;
}

function Share() {
  return <>
    <Label x={42} y={44} size={15}>Invitation</Label>
    <Rect x={42} y={54} width={115} height={110} rx={8} fill={c.paperAlt} />
    <Stationery x={65} y={65} w={68} h={88} />
    <Rect x={169} y={54} width={128} height={110} rx={8} fill={c.surface} stroke={c.line} />
    <Label x={181} y={75} size={13}>Share link</Label>
    <Rect x={181} y={85} width={104} height={22} rx={6} fill={c.paperAlt} />
    <Path d="M191 96h62" stroke={c.lineStrong} strokeWidth={3} strokeLinecap="round" />
    <Rect x={181} y={115} width={104} height={26} rx={13} fill={c.ink} />
    <Label x={207} y={132} color={c.surface}>Share</Label><Focus x={179} y={113} w={108} h={30} />
    <Label x={181} y={155} color={c.muted} size={10}>RSVPs in Guests</Label>
  </>;
}

function EventPage() {
  return <>
    <Label x={42} y={43} size={14}>Event Page editor</Label>
    <Rect x={42} y={54} width={118} height={112} rx={8} fill={c.paper} stroke={c.line} />
    <Label x={52} y={74}>Visibility</Label>
    <Rect x={52} y={83} width={98} height={24} rx={6} fill={c.paperAlt} />
    <Label x={60} y={99} color={c.accentText}>Private</Label><Focus x={50} y={81} w={102} h={28} />
    <Lines x={54} y={123} width={82} />
    <Rect x={174} y={54} width={123} height={112} rx={8} fill="#e3e9dd" stroke={c.lineStrong} />
    <Label x={186} y={75} size={10} color={c.muted}>Preview</Label>
    <Label x={186} y={99} size={15} serif>Garden party</Label>
    <Lines x={187} y={111} width={82} />
    <Path d="M188 147h83" stroke="#829478" strokeWidth={2} />
  </>;
}

const scenes = [Gallery, Editor, Guests, Share, EventPage];

export default function SetupGuideVisual({ step }: { step: number }) {
  const Scene = scenes[step];
  if (!Scene) return null;
  return <View style={s.figure} accessible accessibilityLabel={labels[step]}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={s.art}>
      <Svg width="100%" height="100%" viewBox="0 0 340 198">
        <Rect x={0} y={0} width={340} height={198} fill={c.paperAlt} />
        <Rect x={24} y={14} width={292} height={174} rx={13} fill={c.surface} stroke={c.lineStrong} />
        <Scene />
      </Svg>
    </View>
    <Text style={s.caption}>Illustration of the app</Text>
  </View>;
}

const s = StyleSheet.create({
  figure: { gap: 6 },
  art: { width: '100%', aspectRatio: 340 / 198, overflow: 'hidden', borderRadius: 16 },
  caption: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 12 },
});
