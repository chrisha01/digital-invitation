import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Keyboard, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import WorkspaceIcon from './WorkspaceIcon';
import { workspaceTheme as theme } from './workspace-theme';
import { useReducedMotion, workspaceMotion } from './WorkspaceMotion';

type Size = { width: number; height: number };
type Point = { x: number; y: number };
const MARGIN = 12;
const OPEN_DURATION = 260;
const MAX_OPEN_TRAVEL = 32;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

class PanelPosition {
  private area: Size = { width: 0, height: 0 };
  private size: Size = { width: 0, height: 0 };
  private fraction: Point = { x: 1, y: .92 };
  private point: Point = { x: 0, y: 0 };
  private start: Point = { x: 0, y: 0 };
  private placed = false;
  constructor(private position: Animated.ValueXY) {}
  location(): Point { return this.point; }
  private limits() {
    return { x: Math.max(MARGIN, this.area.width - this.size.width - MARGIN),
      y: Math.max(MARGIN, this.area.height - this.size.height - 90) };
  }
  place(area: Size, size: Size) {
    const sameArea = area.width === this.area.width && area.height === this.area.height;
    this.area = area; this.size = size;
    const l = this.limits();
    this.point = this.placed && sameArea
      ? { x: clamp(this.point.x, MARGIN, l.x), y: clamp(this.point.y, MARGIN, l.y) }
      : { x: MARGIN + this.fraction.x * (l.x - MARGIN), y: MARGIN + this.fraction.y * (l.y - MARGIN) };
    this.placed = true;
    this.save();
    this.position.setValue(this.point);
  }
  responder() {
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.hypot(g.dx, g.dy) > 6,
      onPanResponderGrant: () => { this.start = this.point; },
      onPanResponderMove: (_, g) => {
        if (!Number.isFinite(g.dx) || !Number.isFinite(g.dy)) return;
        const l = this.limits();
        this.point = { x: clamp(this.start.x + g.dx, MARGIN, l.x), y: clamp(this.start.y + g.dy, MARGIN, l.y) };
        this.position.setValue(this.point);
      },
      onPanResponderRelease: () => this.save(),
      onPanResponderTerminate: () => this.save(),
    });
  }
  private save() {
    const l = this.limits();
    this.fraction = { x: l.x === MARGIN ? 0 : (this.point.x - MARGIN) / (l.x - MARGIN),
      y: l.y === MARGIN ? 0 : (this.point.y - MARGIN) / (l.y - MARGIN) };
  }
}

/** A non-modal panel. Touches outside the panel continue to reach the workspace. */
export default function FloatingGuidePanel({ collapsed, onCollapse, onClose, launchPoint, children }: {
  collapsed: boolean; onCollapse: () => void; onClose: () => void; launchPoint?: Point | null; children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [area, setArea] = useState<Size>({ width: 0, height: 0 });
  const [keyboard, setKeyboard] = useState(false);
  const [position] = useState(() => new Animated.ValueXY());
  const [opacity] = useState(() => new Animated.Value(0));
  const [revealOffset] = useState(() => new Animated.ValueXY());
  const previousCollapse = useRef<boolean | null>(null);
  const [mover] = useState(() => new PanelPosition(position));
  const pan = useMemo(() => mover.responder(), [mover]);
  const width = Math.min(collapsed ? 190 : 380, Math.max(0, area.width - MARGIN * 2));
  const height = collapsed ? 56 : Math.min(560, Math.max(0, area.height * .66), Math.max(0, area.height - 102));
  useEffect(() => {
    if (width && height) mover.place(area, { width, height });
  }, [area, width, height, mover]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  useEffect(() => {
    if (!width || !height) return;
    const firstOpen = previousCollapse.current === null;
    const changed = previousCollapse.current !== collapsed;
    previousCollapse.current = collapsed;
    if (reduced !== false || !changed) {
      opacity.setValue(1); revealOffset.setValue({ x: 0, y: 0 }); return;
    }
    const panel = mover.location();
    const dx = firstOpen && launchPoint ? launchPoint.x + 26 - (panel.x + width / 2) : 0;
    const dy = firstOpen && launchPoint ? launchPoint.y + 26 - (panel.y + height / 2) : 10;
    const distance = Math.hypot(dx, dy) || 1;
    const travel = Math.min(1, MAX_OPEN_TRAVEL / distance);
    opacity.setValue(0);
    revealOffset.setValue({ x: dx * travel, y: dy * travel });
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: OPEN_DURATION, easing: workspaceMotion.easing, useNativeDriver: true }),
      Animated.timing(revealOffset, { toValue: { x: 0, y: 0 }, duration: OPEN_DURATION, easing: workspaceMotion.easing, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [collapsed, width, height, launchPoint, mover, opacity, revealOffset, reduced]);
  if (keyboard) return null;
  return <View style={s.overlay} pointerEvents="box-none" onLayout={event => {
    const { width, height } = event.nativeEvent.layout;
    setArea(previous => previous.width === width && previous.height === height ? previous : { width, height });
  }}>
    {width > 0 && height > 0 ? <Animated.View style={[s.position, { width, height, transform: position.getTranslateTransform() }]}>
      <Animated.View style={[s.panel, { width, height, opacity, transform: [
        ...revealOffset.getTranslateTransform(),
        { scale: opacity.interpolate({ inputRange: [0, 1], outputRange: [.96, 1] }) },
      ] }]}>
      <View style={s.header}>
        <View {...pan.panHandlers} style={s.handle}>
          <View style={s.grip} />
          <Text accessibilityRole="header" style={s.title}>Setup guide</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={collapsed ? 'Expand setup guide' : 'Minimize setup guide'}
          onPress={onCollapse} style={s.control}>
          <WorkspaceIcon name={collapsed ? 'up' : 'down'} color={theme.colors.ink} size={20} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close setup guide" onPress={onClose} style={s.control}>
          <WorkspaceIcon name="close" color={theme.colors.muted} size={20} />
        </Pressable>
      </View>
      {!collapsed ? children : null}
      </Animated.View>
    </Animated.View> : null}
  </View>;
}

const s = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 45 },
  position: { position: 'absolute', top: 0, left: 0 },
  panel: { borderRadius: 20, backgroundColor: theme.colors.surface,
    borderWidth: 1, borderColor: theme.colors.lineStrong, overflow: 'hidden', elevation: 14,
    shadowColor: '#302412', shadowOpacity: .2, shadowRadius: 14, shadowOffset: { width: 0, height: 5 } },
  header: { minHeight: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.line },
  handle: { flex: 1, minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 },
  grip: { width: 26, height: 3, borderRadius: 2, backgroundColor: theme.colors.lineStrong, marginBottom: 3 },
  title: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '700' },
  control: { width: 42, height: 46, alignItems: 'center', justifyContent: 'center' },
});
