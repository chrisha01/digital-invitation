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

function useSkeletonPulse() {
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
  return { shown, pulse };
}

/** Placeholder shapes preserve the layout while a list is taking time to load. */
export function ListSkeleton({ kind }: { kind: 'designs' | 'invitations' }) {
  const { shown, pulse } = useSkeletonPulse();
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

/** Content-shaped placeholders for pages whose controls have not loaded yet. */
export function ContentSkeleton({ kind, label }: {
  kind: 'form' | 'panel' | 'album' | 'floor' | 'options' | 'guests' | 'studio' | 'event';
  label: string;
}) {
  const { shown, pulse } = useSkeletonPulse();
  if (!shown) return null;
  const block = { backgroundColor: theme.colors.paperAlt, borderRadius: 8 };
  const panel = { borderWidth: 1, borderColor: theme.colors.line, borderRadius: 16, padding: 16, gap: 12 };
  const line = (width: `${number}%`, height = 15) => <View style={[block, { width, height }]} />;
  return <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityState={{ busy: true }} style={{ opacity: pulse, gap: 14 }}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 14 }}>
      {kind === 'form' || kind === 'options' ? Array.from({ length: 2 }, (_, i) =>
        <View key={i} style={panel}>{line('48%', 20)}{line('30%', 13)}
          <View style={[block, { height: kind === 'form' ? 46 : 64 }]} />{line('65%', 13)}</View>)
        : kind === 'guests' ? Array.from({ length: 3 }, (_, i) =>
          <View key={i} style={[panel, { flexDirection: 'row', alignItems: 'center' }]}>
            <View style={[block, { width: 40, height: 40, borderRadius: 20 }]} />
            <View style={{ flex: 1, gap: 8 }}>{line('62%')}{line('38%', 12)}</View>
          </View>)
        : kind === 'studio' || kind === 'event' ? <View style={panel}>
          {line('55%', 20)}<View style={[block, { width: '100%', aspectRatio: kind === 'studio' ? 1 / 1.4 : 1.5 }]} />
          {line('75%')}{line('45%')}
        </View> : <>
          <View style={panel}>{line('35%', 14)}{line('70%', 23)}{line('48%')}
            {kind === 'floor' ? <View style={[block, { height: 190 }]} /> :
              <View style={[block, { height: 46, marginTop: 4 }]} />}
          </View>
          {kind === 'album' && <><View style={panel}>{line('56%', 19)}{line('80%')}</View>
            <View style={{ flexDirection: 'row', gap: 8 }}>{[0, 1, 2].map(i =>
              <View key={i} style={[block, { flex: 1, aspectRatio: 1 }]} />)}</View></>}
        </>}
    </View>
  </Animated.View>;
}
