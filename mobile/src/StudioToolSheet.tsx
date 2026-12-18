import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { workspaceTheme as theme } from './workspace-theme';

/** A resizable tool surface. Only the handle captures drags, so fields and lists still scroll. */
export default function StudioToolSheet({ children, reduced, onClose, visible = true }: { children: ReactNode; reduced: boolean; onClose: () => void; visible?: boolean }) {
  const { height } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const collapsedHeight = Math.max(220, height * .58);
  const expandedHeight = Math.max(220, height * .88);
  const [sheetHeight] = useState(() => new Animated.Value(collapsedHeight));
  useEffect(() => {
    const target = expanded ? expandedHeight : collapsedHeight;
    if (reduced) { sheetHeight.setValue(target); return; }
    const animation = Animated.timing(sheetHeight, { toValue: target, duration: 220,
      easing: Easing.bezier(.2, .7, .2, 1), useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [expanded, expandedHeight, collapsedHeight, reduced, sheetHeight]);
  const drag = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 5,
    onPanResponderGrant: () => sheetHeight.stopAnimation(),
    onPanResponderMove: (_, gesture) => sheetHeight.setValue(Math.max(collapsedHeight,
      Math.min(expandedHeight, (expanded ? expandedHeight : collapsedHeight) - gesture.dy))),
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy < -45) setExpanded(true);
      else if (gesture.dy > 65) { if (expanded) setExpanded(false); else onClose(); }
      else sheetHeight.setValue(expanded ? expandedHeight : collapsedHeight);
    },
    onPanResponderTerminate: () => sheetHeight.setValue(expanded ? expandedHeight : collapsedHeight),
  }), [expanded, onClose, sheetHeight, collapsedHeight, expandedHeight]);
  return <Modal visible={visible} transparent animationType={reduced ? 'none' : 'slide'} onRequestClose={onClose}>
    <View style={s.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close editing tools" style={StyleSheet.absoluteFill} onPress={onClose} />
      <Animated.View style={[s.sheet, { height: sheetHeight }]}>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={s.inner}>
        <View {...drag.panHandlers} style={s.handleArea}>
          <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse editing tools' : 'Expand editing tools'}
            onPress={() => setExpanded(v => !v)} style={s.handleButton}><View style={s.handle} /></Pressable>
        </View>
        {children}
      </SafeAreaView>
      </Animated.View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(33,29,24,0.16)' },
  sheet: { backgroundColor: theme.colors.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  inner: { flex: 1 },
  handleArea: { alignItems: 'center' },
  handleButton: { width: 80, height: 48, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: theme.colors.lineStrong },
});
