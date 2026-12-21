import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from './WorkspaceMotion';
import { workspaceTheme as theme } from './workspace-theme';

/** Native counterpart of the website's loading-brand seal and wordmark. */
export default function GatherlyLoading({ compact = false, label = 'Loading Gatherly' }: { compact?: boolean; label?: string }) {
  const reduced = useReducedMotion();
  const [arrival] = useState(() => new Animated.Value(0));
  const [word] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced === null) return;
    if (reduced !== false) {
      arrival.setValue(1); word.setValue(1); pulse.setValue(0);
      return;
    }
    arrival.setValue(0); word.setValue(0); pulse.setValue(0);
    const easing = Easing.bezier(.2, .72, .2, 1);
    const enter = Animated.parallel([
      Animated.timing(arrival, { toValue: 1, duration: 440, easing, useNativeDriver: true }),
      Animated.timing(word, { toValue: 1, delay: 100, duration: 520, easing, useNativeDriver: true }),
    ]);
    const loop = Animated.loop(Animated.timing(pulse, {
      toValue: 1, duration: 1900, easing: Easing.linear, useNativeDriver: true,
    }));
    enter.start(); loop.start();
    return () => { enter.stop(); loop.stop(); };
  }, [arrival, word, pulse, reduced]);

  const sealRotation = pulse.interpolate({ inputRange: [0, .23, .43, .58, 1], outputRange: ['0deg', '-7deg', '1deg', '0deg', '0deg'] });
  return <View style={[s.screen, compact && s.compact]} accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}>
    <Animated.View accessible={false} style={[s.brand, { opacity: arrival, transform: [{ translateY: arrival.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }] }]}>
      <View style={s.sealSpace}>
        <Animated.View style={[s.halo, {
          opacity: pulse.interpolate({ inputRange: [0, .22, .48, .58, 1], outputRange: [0, .72, 0, 0, 0] }),
          transform: [{ scale: pulse.interpolate({ inputRange: [0, .22, .48, 1], outputRange: [.9, 1, 1.12, .9] }) }],
        }]} />
        <Animated.View style={[s.seal, { transform: [
          { translateY: pulse.interpolate({ inputRange: [0, .23, .43, .58, 1], outputRange: [0, -2, 1, 0, 0] }) },
          { rotate: sealRotation },
          { scale: pulse.interpolate({ inputRange: [0, .23, .43, .58, 1], outputRange: [1, 1.06, .96, 1, 1] }) },
        ] }]}><Text allowFontScaling={false} style={s.letter}>g</Text></Animated.View>
      </View>
      <Animated.Text allowFontScaling={false} style={[s.word, { opacity: word,
        transform: [{ translateX: word.interpolate({ inputRange: [0, 1], outputRange: [-5, 0] }) }] }]}>Gatherly</Animated.Text>
    </Animated.View>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, width: '100%', backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  compact: { flex: 0, minHeight: 120 },
  brand: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 11 },
  sealSpace: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 50, height: 50, borderRadius: 25, borderWidth: 1, borderColor: theme.colors.accent },
  seal: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.colors.ink, alignItems: 'center', justifyContent: 'center' },
  letter: { color: theme.colors.paper, fontFamily: theme.fonts.brand, fontStyle: 'italic', fontSize: 28, lineHeight: 34 },
  word: { color: theme.colors.ink, fontFamily: theme.fonts.brand, fontSize: 24, marginTop: 2 },
});
