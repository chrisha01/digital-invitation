import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { CardArtwork, EnvelopeArtwork } from './StationeryPreview';
import type { BackdropStyle, CardStyle, EnvelopeStyle } from './designer-api';
import WebStationeryPreview from './WebStationeryPreview';

type Piece = { x: number; y: number; w: number; h: number; dx: number; dy: number; rx?: number; ry?: number; rz?: number; start: number };

/** Each paper panel is clipped independently. Templates choose a mechanism and
 * stagger its panels; the card remains behind the moving paper. */
function panels(envelope: EnvelopeStyle): Piece[] {
  const motion = envelope.openAnimation || '';
  const form = envelope.form || 'classic';
  const whole = (dx: number, dy: number, rx = 0, ry = 0, rz = 0): Piece[] =>
    [{ x: 0, y: 0, w: 1, h: 1, dx, dy, rx, ry, rz, start: 0 }];
  // Keep the motion paths specific to the selected stationery mechanism.
  switch (motion) {
    case 'botanical-unfold': return [
      { x: 0, y: 0, w: .5, h: .55, dx: -.8, dy: -.25, ry: -55, rz: -12, start: 0 },
      { x: .5, y: 0, w: .5, h: .55, dx: .8, dy: -.25, ry: 55, rz: 12, start: .1 },
      { x: 0, y: .55, w: 1, h: .45, dx: 0, dy: .9, rx: -80, start: .2 },
    ];
    case 'seed-sprout': return [
      { x: 0, y: 0, w: .5, h: .7, dx: -.65, dy: -.4, rz: -42, start: .04 },
      { x: .5, y: 0, w: .5, h: .7, dx: .65, dy: -.4, rz: 42, start: .12 },
      { x: 0, y: .7, w: 1, h: .3, dx: 0, dy: 1, rx: -95, start: .2 },
    ];
    case 'heirloom-turn': return whole(-1.05, .03, 0, -120, -3);
    case 'letter-unfold': return [
      { x: 0, y: 0, w: 1, h: .33, dx: 0, dy: -1, rx: 120, start: 0 },
      { x: 0, y: .33, w: 1, h: .34, dx: 1.1, dy: 0, rz: 3, start: .15 },
      { x: 0, y: .67, w: 1, h: .33, dx: 0, dy: .9, rx: -110, start: .23 },
    ];
    case 'bunny-unfurl': return [
      { x: 0, y: 0, w: .5, h: .48, dx: -.18, dy: -.95, rz: -23, start: 0 },
      { x: .5, y: 0, w: .5, h: .48, dx: .18, dy: -.95, rz: 23, start: .1 },
      { x: 0, y: .48, w: 1, h: .52, dx: 0, dy: .92, rx: -70, start: .24 },
    ];
    case 'garden-doors': return [
      { x: 0, y: 0, w: .5, h: 1, dx: -.72, dy: -.08, ry: -105, start: .02 },
      { x: .5, y: 0, w: .5, h: 1, dx: .72, dy: -.08, ry: 105, start: .13 },
    ];
    case 'theatre-rise': return [
      { x: 0, y: 0, w: .25, h: 1, dx: -.4, dy: -.1, ry: -70, start: .09 },
      { x: .25, y: 0, w: .5, h: 1, dx: 0, dy: -1.3, rx: 35, start: 0 },
      { x: .75, y: 0, w: .25, h: 1, dx: .4, dy: -.1, ry: 70, start: .15 },
    ];
    case 'sculpture-release': return [
      { x: 0, y: 0, w: .5, h: .5, dx: -.72, dy: 0, ry: -85, start: .08 },
      { x: .5, y: 0, w: .5, h: .5, dx: .72, dy: 0, ry: 85, start: .08 },
      { x: 0, y: .5, w: 1, h: .5, dx: 0, dy: .95, rx: -65, start: .22 },
    ];
    case 'origami-unfold': return [
      { x: 0, y: 0, w: 1, h: .34, dx: 0, dy: -.95, rx: 115, start: 0 },
      { x: 0, y: .34, w: .5, h: .66, dx: -.7, dy: .3, rz: -36, start: .08 },
      { x: .5, y: .34, w: .5, h: .66, dx: .7, dy: .3, rz: 36, start: .17 },
    ];
    case 'starburst-fold': return [
      { x: 0, y: 0, w: .5, h: .5, dx: -.72, dy: -.8, rz: -35, start: .02 },
      { x: .5, y: 0, w: .5, h: .5, dx: .72, dy: -.8, rz: 35, start: .02 },
      { x: 0, y: .5, w: .5, h: .5, dx: -.8, dy: .8, rz: 30, start: .12 },
      { x: .5, y: .5, w: .5, h: .5, dx: .8, dy: .8, rz: -30, start: .12 },
    ];
    case 'veil-slip': return [
      { x: 0, y: 0, w: 1, h: .25, dx: -.15, dy: -1.1, rx: 25, start: .1 },
      { x: 0, y: .25, w: 1, h: .5, dx: 1.2, dy: -.08, rz: 8, start: 0 },
      { x: 0, y: .75, w: 1, h: .25, dx: .12, dy: 1.1, rx: -25, start: .18 },
    ];
    case 'lace-unveil': return [
      { x: 0, y: 0, w: .5, h: 1, dx: -.85, dy: -.1, ry: -65, start: .06 },
      { x: .5, y: 0, w: .5, h: 1, dx: .85, dy: -.1, ry: 65, start: .16 },
    ];
    case 'picnic-unpack': return [
      { x: 0, y: 0, w: 1, h: .48, dx: -.15, dy: -.95, rx: 100, start: 0 },
      { x: 0, y: .48, w: 1, h: .52, dx: .1, dy: .95, rx: -65, start: .15 },
    ];
    case 'celestial-turn': return [
      { x: 0, y: 0, w: .5, h: 1, dx: -.8, dy: -.1, ry: -90, rz: -12, start: 0 },
      { x: .5, y: 0, w: .5, h: 1, dx: .8, dy: .1, ry: 90, rz: 12, start: .1 },
    ];
    case 'party-pop': return [
      { x: 0, y: 0, w: 1, h: .4, dx: 0, dy: -1.2, rx: 80, start: 0 },
      { x: 0, y: .4, w: .5, h: .6, dx: -.8, dy: .45, rz: -25, start: .08 },
      { x: .5, y: .4, w: .5, h: .6, dx: .8, dy: .45, rz: 25, start: .12 },
    ];
    default: break;
  }
  if (['gatefold', 'garden-doors', 'theatre-rise'].includes(motion) || form === 'gatefold') return [
    { x: 0, y: 0, w: .5, h: 1, dx: -.55, dy: 0, ry: -110, start: .02 },
    { x: .5, y: 0, w: .5, h: 1, dx: .55, dy: 0, ry: 110, start: .09 },
  ];
  if (['band', 'veil-slip', 'lace-unveil'].includes(motion) || form === 'belly-band') return [
    { x: 0, y: .36, w: 1, h: .28, dx: 1.12, dy: 0, rz: 5, start: 0 },
    { x: 0, y: 0, w: 1, h: .36, dx: 0, dy: -.8, rx: 100, start: .15 },
    { x: 0, y: .64, w: 1, h: .36, dx: 0, dy: .8, rx: -85, start: .2 },
  ];
  if (['untie', 'botanical-unfold'].includes(motion) || form === 'ribbon-wrap') return [
    { x: 0, y: 0, w: .5, h: .52, dx: -.78, dy: -.38, rz: -30, start: 0 },
    { x: .5, y: 0, w: .5, h: .52, dx: .78, dy: -.38, rz: 30, start: .07 },
    { x: 0, y: .52, w: 1, h: .48, dx: 0, dy: .85, rx: -75, start: .2 },
  ];
  if (['starburst-fold', 'origami-unfold', 'sculpture-release', 'party-pop', 'bunny-unfurl'].includes(motion)) return [
    { x: 0, y: 0, w: .5, h: .5, dx: -.55, dy: -.65, rz: -18, start: .02 },
    { x: .5, y: 0, w: .5, h: .5, dx: .55, dy: -.65, rz: 18, start: .06 },
    { x: 0, y: .5, w: .5, h: .5, dx: -.55, dy: .65, rz: 14, start: .12 },
    { x: .5, y: .5, w: .5, h: .5, dx: .55, dy: .65, rz: -14, start: .16 },
  ];
  if (['folio', 'heirloom-turn', 'celestial-turn'].includes(motion) || form === 'folio') return whole(-.9, 0, 0, -100);
  if (['slide', 'letter-unfold', 'picnic-unpack'].includes(motion) || form === 'slipcase') return whole(1.15, 0, 0, 0, 3);
  if (motion === 'grand-open') return [
    { x: 0, y: 0, w: 1, h: .58, dx: 0, dy: -.85, rx: 110, start: 0 },
    { x: 0, y: .58, w: 1, h: .42, dx: 0, dy: .9, rx: -70, start: .16 },
  ];
  return [
    { x: 0, y: 0, w: 1, h: .53, dx: 0, dy: -.65, rx: 115, start: 0 },
    { x: 0, y: .53, w: 1, h: .47, dx: 0, dy: .8, rx: -55, start: .22 },
  ];
}

type Props = { envelope: EnvelopeStyle; card: CardStyle; host: string; reduced: boolean; designSlug?: string; backdrop?: BackdropStyle };

export default function EnvelopeOpeningPreview(props: Props) {
  const { width, height } = useWindowDimensions();
  const stageW = Math.max(180, Math.min(width - 42, 370));
  const stageH = Math.max(220, Math.min(height - 260, stageW * 1.45));
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [showCard, setShowCard] = useState(false);
  const [revision, setRevision] = useState(0);
  return <View style={s.container}>
    <WebStationeryPreview mode={showCard || props.reduced ? 'card' : 'opening'} width={stageW}
      height={status === 'ready' ? stageH : stageH + 68} card={props.card} envelope={props.envelope}
      host={props.host} designSlug={props.designSlug} backdrop={props.backdrop} reduced={props.reduced} revision={revision} onStatus={setStatus}
      fallback={<NativeEnvelopeOpeningPreview {...props} />} />
    {status === 'ready' && !props.reduced && <View style={s.actions}>
      <Pressable accessibilityRole="button" style={s.primary} onPress={() => { setShowCard(false); setRevision(n => n + 1); }}>
        <Text style={s.primaryText}>Replay opening</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.secondary} onPress={() => setShowCard(true)}>
        <Text style={s.link}>Skip to card</Text>
      </Pressable>
    </View>}
  </View>;
}

function NativeEnvelopeOpeningPreview({ envelope, card, host, reduced, designSlug }: Props) {
  const { width, height } = useWindowDimensions();
  const stageW = Math.max(180, Math.min(width - 42, 370));
  const stageH = Math.max(220, Math.min(height - 260, stageW * 1.45));
  const envW = stageW * .91, envH = envW * .7;
  const envX = (stageW - envW) / 2, envY = (stageH - envH) / 2;
  const cardW = Math.min(stageW * .84, stageH / 1.4 * .92);
  const [progress] = useState(() => new Animated.Value(0));
  const [finished, setFinished] = useState(false);
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const pieces = panels(envelope);
  useEffect(() => () => { animation.current?.stop(); }, []);
  useEffect(() => {
    if (reduced) {
      animation.current?.stop();
      progress.setValue(1);
    }
  }, [reduced, progress]);
  function play() {
    animation.current?.stop();
    if (reduced) { progress.setValue(1); setFinished(true); return; }
    progress.setValue(0); setFinished(false);
    animation.current = Animated.timing(progress, {
      toValue: 1, duration: envelope.openAnimation === 'quick' ? 1500 : envelope.openAnimation === 'slow' ? 3300 : 2400,
      easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
    });
    animation.current.start(({ finished: done }) => { if (done) setFinished(true); });
  }
  function skip() { animation.current?.stop(); progress.setValue(1); setFinished(true); }
  const cardScale = progress.interpolate({ inputRange: [0, .38, .7, 1], outputRange: [.48, .48, .76, 1] });
  const cardLift = progress.interpolate({ inputRange: [0, .38, .7, 1], outputRange: [0, 0, -stageH * .13, 0] });
  return <View style={s.container}>
    <View style={[s.stage, { width: stageW, height: stageH }]}>
      <Animated.View style={{ position: 'absolute', left: (stageW - cardW) / 2, top: (stageH - cardW * 1.4) / 2,
        opacity: progress.interpolate({ inputRange: [0, .25, .48], outputRange: [0, 0, 1], extrapolate: 'clamp' }),
        transform: [{ translateY: cardLift }, { scale: cardScale }] }}>
        <CardArtwork card={card} width={cardW} designSlug={designSlug} />
      </Animated.View>
      {pieces.map((piece, index) => {
        const left = envW * piece.x, top = envH * piece.y;
        const inputRange = [0, Math.max(.001, piece.start), .72, .95].filter((n, i, arr) => i === 0 || n > arr[i - 1]);
        const interpolate = (end: number) => progress.interpolate({
          inputRange, outputRange: inputRange.length === 4 ? [0, 0, end, end] : [0, end, end], extrapolate: 'clamp',
        });
        const rotate = (end: number) => progress.interpolate({
          inputRange, outputRange: inputRange.length === 4 ? ['0deg', '0deg', end + 'deg', end + 'deg'] : ['0deg', end + 'deg', end + 'deg'], extrapolate: 'clamp',
        });
        return <Animated.View key={index} style={{ position: 'absolute', overflow: 'hidden',
          left: envX + left, top: envY + top, width: envW * piece.w, height: envH * piece.h,
          opacity: progress.interpolate({ inputRange: [.67, .92], outputRange: [1, 0], extrapolate: 'clamp' }),
          transform: [{ perspective: 700 }, { translateX: interpolate(piece.dx * envW) },
            { translateY: interpolate(piece.dy * envH) }, { rotateX: rotate(piece.rx || 0) },
            { rotateY: rotate(piece.ry || 0) }, { rotate: rotate(piece.rz || 0) }],
        }}>
          <View style={{ position: 'absolute', left: -left, top: -top }}>
            <EnvelopeArtwork envelope={envelope} monogram={host} width={envW} />
          </View>
        </Animated.View>;
      })}
    </View>
    <View style={s.actions}>
      <Pressable accessibilityRole="button" onPress={play} style={s.primary}>
        <Text style={s.primaryText}>{finished ? 'Replay opening' : 'Play opening'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={skip} style={s.secondary}>
        <Text style={s.link}>Skip to card</Text>
      </Pressable>
    </View>
    {reduced ? <Text style={s.note}>Reduced motion is on. Opening shows the card directly.</Text> : null}
  </View>;
}

const s = StyleSheet.create({
  container: { alignItems: 'center', gap: 8 },
  stage: { overflow: 'hidden', borderRadius: 18, backgroundColor: '#e9e1d6' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  primary: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 24, backgroundColor: '#29251f' },
  primaryText: { color: '#fffaf2', fontSize: 15, fontWeight: '700' },
  secondary: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10 },
  link: { color: '#745531', fontSize: 15, fontWeight: '600' },
  note: { color: '#675c50', fontSize: 13, textAlign: 'center' },
});
