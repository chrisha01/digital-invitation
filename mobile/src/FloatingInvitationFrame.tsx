import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { BlurTargetView, BlurView } from 'expo-blur';
import {
  AccessibilityInfo, Animated, Easing, ScrollView, StyleSheet, Text, View,
  type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle,
} from 'react-native';
import WorkspaceIcon from './WorkspaceIcon';
import EdgeSwipeBack from './EdgeSwipeBack';
import Pressable from './IconInteraction';
import { workspaceTheme as theme } from './workspace-theme';

// Match the home navigation's 180 ms ease transition when the page scrolls.
const headerMotion = { duration: 180, easing: Easing.bezier(0.25, 0.1, 0.25, 1), scrollThreshold: 12 };
export const floatingBackSpacing = { paddingTop: 70 };
export const BackDestinationContext = createContext<string | undefined>(undefined);
type ScrollHandler = (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
function ScrollContent({ render, onScroll }: { render: (onScroll: ScrollHandler) => ReactNode; onScroll: ScrollHandler }) {
  return render(onScroll);
}

export function FloatingBackFrame({ onBack, label, disabled, children }: {
  onBack: () => void; label: string; disabled?: boolean; children: (onScroll: ScrollHandler) => ReactNode;
}) {
  const previous = useContext(BackDestinationContext);
  const backLabel = label === 'Invitation' && previous ? previous : label;
  const [opacity] = useState(() => new Animated.Value(0));
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const scrolled = useRef(false);
  const reducedMotion = useRef(true);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) reducedMotion.current = value; });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reducedMotion.current = value; });
    return () => { active = false; listener.remove(); opacity.stopAnimation(); };
  }, [opacity]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y > headerMotion.scrollThreshold;
    if (next === scrolled.current) return;
    scrolled.current = next;
    if (reducedMotion.current) { opacity.setValue(next ? 1 : 0); return; }
    Animated.timing(opacity, { toValue: next ? 1 : 0, duration: headerMotion.duration,
      easing: headerMotion.easing, useNativeDriver: true }).start();
  }, [opacity]);

  return <EdgeSwipeBack onBack={onBack} disabled={disabled}><View style={s.root}>
    <BlurTargetView ref={blurTarget} style={s.root}>
      <ScrollContent render={children} onScroll={onScroll} />
    </BlurTargetView>
    <View style={s.header} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel={backLabel === 'Cancel' ? 'Cancel' : `Back to ${backLabel}`} disabled={disabled} onPress={onBack}
        style={({ pressed }) => [s.back, pressed && s.pressed]}>
        <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurView" intensity={55} tint="light"
          pointerEvents="none" style={s.blur} />
        <Animated.View pointerEvents="none" style={[s.surface, { opacity }]} />
        <WorkspaceIcon name="back" color={theme.colors.accentText} size={19} />
        <Text style={s.label}>{backLabel}</Text>
      </Pressable>
    </View>
  </View></EdgeSwipeBack>;
}

export default function FloatingInvitationFrame({ onBack, contentStyle, children }: {
  onBack: () => void; contentStyle: StyleProp<ViewStyle>; children: ReactNode;
}) {
  return <FloatingBackFrame onBack={onBack} label="Invitations">{onScroll =>
    <ScrollView contentContainerStyle={[contentStyle, floatingBackSpacing]} onScroll={onScroll} scrollEventThrottle={16}
      scrollIndicatorInsets={{ top: 60 }}>{children}</ScrollView>}
  </FloatingBackFrame>;
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: { position: 'absolute', top: 10, left: 22, zIndex: 10 },
  blur: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  surface: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(255,252,247,0.12)',
    borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(176,141,87,0.4)' },
  back: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 48, paddingHorizontal: 15,
    borderRadius: 24, overflow: 'hidden' },
  label: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontWeight: '700', fontSize: 14, marginTop: 5 },
  pressed: { opacity: 0.76 },
});
