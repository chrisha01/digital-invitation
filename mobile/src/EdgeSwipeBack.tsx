import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useReducedMotion } from './WorkspaceMotion';
import { workspaceTheme as theme } from './workspace-theme';

const EDGE = 24;
const MIN_DISTANCE = 72;
const RETURN_MS = 240;
const MAX_DRAG = 30;
type Swipe = { x: number; y: number; edge: 'left' | 'right'; active: boolean };

/** Follow an inward edge swipe while leaving vertical scrolling to the child. */
export default function EdgeSwipeBack({ onBack, disabled, children }: {
  onBack: () => void; disabled?: boolean; children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const start = useRef<Swipe | null>(null);
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const [offset] = useState(() => new Animated.Value(0));
  const [arrival] = useState(() => new Animated.Value(0));

  useEffect(() => () => { animation.current?.stop(); }, []);
  useEffect(() => {
    if (reduced !== false) return;
    const enter = Animated.timing(arrival, {
      toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    enter.start();
    return () => enter.stop();
  }, [arrival, reduced]);

  function begin(event: GestureResponderEvent) {
    const { pageX: x, pageY: y, touches } = event.nativeEvent;
    if (disabled || touches.length !== 1) { start.current = null; return; }
    const edge = x <= EDGE ? 'left' : x >= width - EDGE ? 'right' : null;
    if (!edge) { start.current = null; return; }
    animation.current?.stop();
    offset.setValue(0);
    start.current = { x, y, edge, active: false };
  }

  function move(event: GestureResponderEvent) {
    const initial = start.current;
    if (!initial || disabled) return;
    const dx = event.nativeEvent.pageX - initial.x;
    const dy = event.nativeEvent.pageY - initial.y;
    const inward = initial.edge === 'right' ? -dx : dx;
    if (!initial.active && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
      start.current = null; return;
    }
    if (inward > 10 && inward > Math.abs(dy) * 1.6) initial.active = true;
    if (initial.active && reduced === false) {
      // Resistance increases as the finger travels farther into the page.
      const distance = MAX_DRAG * (1 - Math.exp(-Math.max(0, inward) / 90));
      offset.setValue((initial.edge === 'right' ? -1 : 1) * distance);
    }
  }

  function claimHorizontal(event: GestureResponderEvent) {
    const initial = start.current;
    if (!initial || disabled || event.nativeEvent.touches.length !== 1) return false;
    const dx = event.nativeEvent.pageX - initial.x;
    const dy = event.nativeEvent.pageY - initial.y;
    const inward = initial.edge === 'right' ? -dx : dx;
    if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
      start.current = null; return false;
    }
    return inward > 10 && inward > Math.abs(dy) * 1.6;
  }

  function returnHome() {
    if (reduced !== false) { offset.setValue(0); return; }
    animation.current = Animated.timing(offset, {
      toValue: 0, duration: RETURN_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.current.start();
  }

  function end(event: GestureResponderEvent) {
    const initial = start.current;
    start.current = null;
    if (!initial || disabled) return;
    const dx = event.nativeEvent.pageX - initial.x;
    const dy = event.nativeEvent.pageY - initial.y;
    const inward = initial.edge === 'right' ? -dx : dx;
    if (inward < MIN_DISTANCE || inward <= Math.abs(dy) * 1.6) { returnHome(); return; }
    // Navigate immediately. If a discard prompt keeps this screen open, settle it back.
    returnHome();
    onBack();
  }

  function cancel() { start.current = null; returnHome(); }
  return <View style={s.container}
    onStartShouldSetResponderCapture={event => { begin(event); return false; }}
    onMoveShouldSetResponderCapture={claimHorizontal}
    onResponderGrant={event => { if (start.current) start.current.active = true; move(event); return true; }}
    onResponderMove={move} onResponderRelease={end} onResponderTerminate={cancel}
    onResponderTerminationRequest={() => false}>
    <Animated.View style={[s.page, {
      opacity: reduced === false ? arrival.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) : 1,
      transform: [{ translateX: reduced === false ? Animated.add(offset, arrival.interpolate({ inputRange: [0, 1], outputRange: [6, 0] })) : offset }],
    }]}>
      {children}
    </Animated.View>
  </View>;
}

const s = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden', backgroundColor: theme.colors.paperAlt },
  page: { flex: 1, backgroundColor: theme.colors.paper },
});
