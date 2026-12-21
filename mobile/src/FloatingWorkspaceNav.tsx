import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import WorkspaceIcon, { type WorkspaceIconName } from './WorkspaceIcon';
import Pressable from './IconInteraction';
import { workspaceNavigation, workspaceTheme as theme } from './workspace-theme';
import { useReducedMotion, workspaceMotion } from './WorkspaceMotion';

export type WorkspaceDestination = 'invitations' | 'designs' | 'explore' | 'account';
const destinations: { key: WorkspaceDestination; label: string; icon: WorkspaceIconName }[] = [
  { key: 'invitations', label: 'Invitations', icon: 'invitations' },
  { key: 'designs', label: 'Designs', icon: 'designs' },
  { key: 'explore', label: 'Explore', icon: 'explore' },
  { key: 'account', label: 'Account', icon: 'account' },
];

function NavigationTab({ destination, active, onNavigate }: {
  destination: typeof destinations[number]; active: boolean;
  onNavigate: (destination: WorkspaceDestination) => void;
}) {
  return <Pressable accessibilityRole="tab" accessibilityLabel={destination.label} accessibilityState={{ selected: active }}
    onPress={() => onNavigate(destination.key)} style={s.tab}>
    <WorkspaceIcon name={destination.icon} size={24} selected={active}
      color={active ? theme.colors.ink : theme.colors.muted} />
    <Text style={[s.label, active && s.active]}>{destination.label}</Text>
  </Pressable>;
}

export default function FloatingWorkspaceNav({ active, onNavigate, signedIn }: {
  active: WorkspaceDestination; onNavigate: (destination: WorkspaceDestination) => void; signedIn: boolean;
}) {
  const { width } = useWindowDimensions();
  const barWidth = Math.min(460, Math.max(0, width - 28));
  const [keyboard, setKeyboard] = useState(false);
  const reduced = useReducedMotion();
  const visible = signedIn ? destinations : [
    { key: 'invitations' as const, label: 'Sign in', icon: 'account' as const },
    destinations[2],
  ];
  const activeIndex = visible.findIndex(destination => destination.key === active);
  // Match the bar's six-point padding and one-point border on each side.
  const tabWidth = Math.max(0, (barWidth - 14) / visible.length);
  const [position] = useState(() => new Animated.Value(Math.max(0, activeIndex) * tabWidth));
  const previousWidth = useRef(tabWidth);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  useEffect(() => {
    const target = Math.max(0, activeIndex) * tabWidth;
    if (reduced !== false || previousWidth.current !== tabWidth || activeIndex < 0) {
      previousWidth.current = tabWidth;
      position.setValue(target);
      return;
    }
    const animation = Animated.timing(position, {
      toValue: target, duration: workspaceMotion.reveal, easing: workspaceMotion.easing, useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [activeIndex, tabWidth, reduced, position]);
  if (keyboard) return null;
  return <View style={s.overlay} pointerEvents="box-none">
    <View style={[s.anchor, { width: barWidth }]} pointerEvents="box-none">
      <View style={s.bar} accessibilityRole="tablist">
        {activeIndex >= 0 ? <Animated.View pointerEvents="none" accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[s.indicator, { width: Math.max(0, tabWidth - 6), transform: [{ translateX: position }] }]} /> : null}
        {visible.map(destination => <NavigationTab key={destination.key} destination={destination}
          active={active === destination.key} onNavigate={onNavigate} />)}
      </View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 30 },
  anchor: { position: 'absolute', bottom: workspaceNavigation.bottom, alignSelf: 'center' },
  bar: { flexDirection: 'row', padding: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.colors.line,
    backgroundColor: '#fffcf7', shadowColor: '#302412', shadowOpacity: .2, shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 }, elevation: 7 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 999 },
  indicator: { position: 'absolute', left: 10, top: 7, bottom: 7, borderRadius: 999, backgroundColor: theme.colors.paperAlt },
  label: { fontFamily: theme.fonts.ui, fontSize: 13, color: theme.colors.muted },
  active: { color: theme.colors.ink, fontWeight: '600' },
});
