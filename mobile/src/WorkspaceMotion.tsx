import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { workspaceTheme as theme } from './workspace-theme';

export const workspaceMotion = {
  quick: 150,
  reveal: 240,
  easing: Easing.bezier(0.2, 0.7, 0.2, 1),
} as const;

let motionPreference: boolean | null = null;
const motionListeners = new Set<() => void>();
let stopMotionSubscription: (() => void) | undefined;

function subscribeToMotion(listener: () => void) {
  motionListeners.add(listener);
  if (!stopMotionSubscription) {
    let active = true;
    const update = (value: boolean) => {
      if (!active || motionPreference === value) return;
      motionPreference = value;
      motionListeners.forEach(notify => notify());
    };
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    void AccessibilityInfo.isReduceMotionEnabled().then(update).catch(() => update(true));
    stopMotionSubscription = () => { active = false; subscription.remove(); };
  }
  return () => {
    motionListeners.delete(listener);
    if (!motionListeners.size) { stopMotionSubscription?.(); stopMotionSubscription = undefined; }
  };
}
const getMotionSnapshot = () => motionPreference;
const getServerMotionSnapshot = () => null;

/** Share one native accessibility subscription across all motion consumers. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribeToMotion, getMotionSnapshot, getServerMotionSnapshot);
}

/** Use for newly disclosed content and deliberate step changes. */
export function MotionReveal({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced === null) return;
    if (reduced) { progress.setValue(1); return; }
    const animation = Animated.timing(progress, {
      toValue: 1, duration: workspaceMotion.reveal, easing: workspaceMotion.easing, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduced]);
  return <Animated.View style={[style, { opacity: progress, transform: [{ translateY: progress.interpolate({
    inputRange: [0, 1], outputRange: [8, 0],
  }) }] }]}>{children}</Animated.View>;
}

/** The chevron keeps its position as a disclosure opens and closes. */
export function DisclosureChevron({ expanded }: { expanded: boolean }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));
  useEffect(() => {
    if (reduced) { progress.setValue(expanded ? 1 : 0); return; }
    const animation = Animated.timing(progress, { toValue: expanded ? 1 : 0,
      duration: workspaceMotion.quick, easing: workspaceMotion.easing, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [expanded, progress, reduced]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{
    transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }],
  }}><Svg width={19} height={19} viewBox="0 0 24 24">
    <Path d="m9 6 6 6-6 6" stroke="#685e52" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg></Animated.View>;
}

/** A compact usage meter. Width is the only layout property animated here. */
export function MotionMeter({ value, max }: { value: number; max: number }) {
  const reduced = useReducedMotion();
  const fraction = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const [progress] = useState(() => new Animated.Value(fraction));
  useEffect(() => {
    if (reduced !== false) { progress.setValue(fraction); return; }
    const animation = Animated.timing(progress, { toValue: fraction, duration: workspaceMotion.reveal,
      easing: workspaceMotion.easing, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [fraction, progress, reduced]);
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max, now: Math.min(value, max) }} style={{
    height: 6, borderRadius: 3, backgroundColor: theme.colors.line, overflow: 'hidden',
  }}><Animated.View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.accentText,
    width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} /></View>;
}

/** Placeholder shapes preserve the layout while a list is taking time to load. */
export function ListSkeleton({ kind }: { kind: 'designs' | 'invitations' }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(false);
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 350);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!shown || reduced !== false) { pulse.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: .55, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [shown, reduced, pulse]);
  if (!shown) return null;
  const block = { backgroundColor: theme.colors.paperAlt, borderRadius: 8 };
  return <Animated.View accessibilityLabel={`Loading ${kind}`} accessible accessibilityRole="progressbar"
    style={{ opacity: pulse, flexDirection: kind === 'designs' ? 'row' : 'column', gap: 12 }}>
    {Array.from({ length: 2 }, (_, index) => kind === 'designs'
      ? <View key={index} style={{ flex: 1, gap: 8 }}>
        <View style={[block, { aspectRatio: 1 / 1.4 }]} /><View style={[block, { height: 15, width: '65%' }]} />
      </View>
      : <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16,
        borderWidth: 1, borderColor: theme.colors.line, borderRadius: 16 }}>
        <View style={[block, { width: 56, height: 76 }]} />
        <View style={{ flex: 1, gap: 8 }}><View style={[block, { height: 18, width: '75%' }]} />
          <View style={[block, { height: 14, width: '50%' }]} /></View>
      </View>)}
  </Animated.View>;
}
