import { useEffect, useMemo, useState } from 'react';
import { Animated, Keyboard, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import GatherlyMark from './GatherlyMark';
import { useReducedMotion, workspaceMotion } from './WorkspaceMotion';

const KEY = 'gatherly.guide.launcher.position.v1';
const SIZE = 52;
const MARGIN = 12;
const ATTENTION_INTERVAL = 10_000;
type Point = { x: number; y: number };
type Bounds = { width: number; height: number };
type Dock = { side: 'left' | 'right'; fraction: number };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

class LauncherDock {
  private dock: Dock = { side: 'right', fraction: .62 };
  private bounds: Bounds = { width: 0, height: 0 };
  private point: Point = { x: 0, y: 0 };
  private start: Point = { x: 0, y: 0 };
  private reduced: boolean | null = null;
  private animation?: Animated.CompositeAnimation;
  constructor(private position: Animated.ValueXY) {}
  async restore() {
    try {
      const value = JSON.parse(await SecureStore.getItemAsync(KEY) || 'null') as Dock | null;
      if (value && (value.side === 'left' || value.side === 'right') && Number.isFinite(value.fraction))
        this.dock = { side: value.side, fraction: clamp(value.fraction, 0, 1) };
    } catch { /* Use the default position. */ }
  }
  private limits() {
    return { right: Math.max(MARGIN, this.bounds.width - SIZE - MARGIN),
      bottom: Math.max(MARGIN, this.bounds.height - SIZE - 100) };
  }
  place(bounds: Bounds, reduced: boolean | null) {
    this.bounds = bounds; this.reduced = reduced; this.animation?.stop();
    if (!bounds.width || !bounds.height) return;
    const l = this.limits();
    this.point = { x: this.dock.side === 'left' ? MARGIN : l.right, y: MARGIN + this.dock.fraction * (l.bottom - MARGIN) };
    this.position.setValue(this.point);
  }
  stop() { this.animation?.stop(); }
  location(): Point { return this.point; }
  private settle() {
    const l = this.limits();
    const side = this.point.x + SIZE / 2 < this.bounds.width / 2 ? 'left' : 'right';
    this.dock = { side, fraction: l.bottom === MARGIN ? 0 : (this.point.y - MARGIN) / (l.bottom - MARGIN) };
    this.point = { x: side === 'left' ? MARGIN : l.right, y: this.point.y };
    this.stop();
    if (this.reduced !== false) this.position.setValue(this.point);
    else {
      this.animation = Animated.timing(this.position, { toValue: this.point, duration: workspaceMotion.quick,
        easing: workspaceMotion.easing, useNativeDriver: false });
      this.animation.start();
    }
    void SecureStore.setItemAsync(KEY, JSON.stringify(this.dock)).catch(() => undefined);
  }
  responder(onDrag: () => void) {
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.hypot(g.dx, g.dy) > 6,
      onPanResponderGrant: () => { onDrag(); this.stop(); this.start = this.point; this.position.setValue(this.point); },
      onPanResponderMove: (_, g) => {
        if (!Number.isFinite(g.dx) || !Number.isFinite(g.dy)) return;
        const l = this.limits();
        this.point = { x: clamp(this.start.x + g.dx, MARGIN, l.right), y: clamp(this.start.y + g.dy, MARGIN, l.bottom) };
        this.position.setValue(this.point);
      },
      onPanResponderRelease: () => this.settle(),
      onPanResponderTerminate: () => this.settle(),
    });
  }
}

export default function FloatingSetupGuide({ onOpen, visible, remaining }: { onOpen: (point: Point) => void; visible: boolean; remaining: number | null }) {
  const reduced = useReducedMotion();
  const [bounds, setBounds] = useState<Bounds>({ width: 0, height: 0 });
  const [loaded, setLoaded] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [position] = useState(() => new Animated.ValueXY());
  const [attention] = useState(() => new Animated.Value(0));
  const [dock] = useState(() => new LauncherDock(position));
  const pan = useMemo(() => dock.responder(() => { attention.stopAnimation(); attention.setValue(0); }), [dock, attention]);
  useEffect(() => {
    let active = true;
    void dock.restore().finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [dock]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  useEffect(() => {
    if (loaded) dock.place(bounds, reduced);
    return () => dock.stop();
  }, [bounds, loaded, reduced, dock]);
  useEffect(() => {
    attention.setValue(0);
    if (!visible || keyboard || !loaded || !bounds.width || !bounds.height || !remaining || reduced !== false) return;
    const move = (toValue: number, duration: number) => Animated.timing(attention, {
      toValue, duration, easing: workspaceMotion.easing, useNativeDriver: true,
    });
    let animation: Animated.CompositeAnimation | undefined;
    const pulse = () => {
      animation?.stop();
      attention.setValue(0);
      animation = Animated.sequence([move(1, 300), move(0, 360), move(1, 300), move(0, 360)]);
      animation.start();
    };
    let repeat: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => { pulse(); repeat = setInterval(pulse, ATTENTION_INTERVAL); }, 600);
    return () => { clearTimeout(first); if (repeat) clearInterval(repeat); animation?.stop(); attention.setValue(0); };
  }, [attention, visible, keyboard, loaded, bounds.width, bounds.height, remaining, reduced]);
  if (!visible || keyboard) return null;
  return <View style={s.overlay} pointerEvents="box-none" onLayout={event => {
    const { width, height } = event.nativeEvent.layout;
    setBounds(previous => previous.width === width && previous.height === height ? previous : { width, height });
  }}>
    {loaded && bounds.width > 0 && bounds.height > 0 ? <Animated.View {...pan.panHandlers}
      style={[s.launcher, { transform: position.getTranslateTransform() }]}>
      <Animated.View style={[s.launcherSurface, {
        opacity: attention.interpolate({ inputRange: [0, 1], outputRange: [.8, 1] }),
        transform: [{ scale: attention.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }],
      }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={remaining ? `Setup guide, ${remaining} tasks remaining` : 'Setup guide'}
        accessibilityHint="Open the floating walkthrough, or drag to move."
        onPress={() => { attention.stopAnimation(); attention.setValue(0); onOpen(dock.location()); }} style={({ pressed }) => [s.button, pressed && s.pressed]}>
        <GatherlyMark size={SIZE} />
      </Pressable>
      </Animated.View>
      {remaining ? <View pointerEvents="none" style={s.badge} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text allowFontScaling={false} style={s.badgeText}>{remaining}</Text>
      </View> : null}
    </Animated.View> : null}
  </View>;
}

const s = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 40 },
  launcher: { position: 'absolute', top: 0, left: 0, width: SIZE, height: SIZE },
  launcherSurface: { width: SIZE, height: SIZE, borderRadius: SIZE / 2,
    backgroundColor: '#211d18', shadowColor: '#000', shadowOpacity: .22, shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  button: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, paddingHorizontal: 3,
    borderRadius: 10, backgroundColor: '#9b5620', borderWidth: 1.5, borderColor: '#faf7f2', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700', lineHeight: 15 },
  pressed: { opacity: .8 },
});
