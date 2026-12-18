import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { useReducedMotion } from './WorkspaceMotion';

const tabs = ['invitations', 'designs', 'explore', 'account'];

/** A short native-driven handoff after the router changes the visible screen. */
export default function WorkspaceScreenTransition({ screen, children }: { screen: string; children: ReactNode }) {
  const previous = useRef(screen);
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  const [direction] = useState(() => new Animated.Value(1));

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = screen;
    if (from === screen || reduced !== false) { progress.setValue(1); return; }
    const fromTab = tabs.indexOf(from);
    const toTab = tabs.indexOf(screen);
    const backwards = fromTab >= 0 && toTab >= 0 ? toTab < fromTab : toTab >= 0 && fromTab < 0;
    direction.setValue(backwards ? -1 : 1);
    progress.setValue(0);
    const transition = Animated.timing(progress, {
      toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [screen, reduced, progress, direction]);

  return <Animated.View style={[s.body, {
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
    transform: [{ translateX: Animated.multiply(direction, progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] })) }],
  }]}>{children}</Animated.View>;
}

const s = StyleSheet.create({ body: { flex: 1 } });
