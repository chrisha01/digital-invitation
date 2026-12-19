import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { HostNotification } from './api';
import Pressable from './IconInteraction';
import WorkspaceIcon from './WorkspaceIcon';
import { useReducedMotion, workspaceMotion } from './WorkspaceMotion';
import { workspaceTheme } from './workspace-theme';

const { colors, fonts } = workspaceTheme;
const DISPLAY_MS = 7000;

function replyText(status: HostNotification['status']) {
  return status === 'yes' ? 'is going' : status === 'no' ? 'is not going' : 'might go';
}

function Banner({ item, onDismiss, onOpen }: {
  item: HostNotification; onDismiss: () => void; onOpen: (id: string, noticeId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced === false ? 0 : 1));
  const [screenReader, setScreenReader] = useState(true);
  const closing = useRef(false);
  const animation = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(value => { if (active) setScreenReader(value); });
    const listener = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => { active = false; listener.remove(); };
  }, []);

  useEffect(() => {
    if (reduced !== false) { progress.setValue(1); return; }
    const enter = Animated.timing(progress, {
      toValue: 1, duration: workspaceMotion.reveal, easing: workspaceMotion.easing, useNativeDriver: true,
    });
    animation.current = enter;
    enter.start();
    return () => enter.stop();
  }, [progress, reduced]);

  useEffect(() => () => animation.current?.stop(), []);
  const dismiss = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    if (reduced !== false) { onDismiss(); return; }
    animation.current?.stop();
    const exit = Animated.timing(progress, {
      toValue: 0, duration: workspaceMotion.quick, easing: workspaceMotion.easing, useNativeDriver: true,
    });
    animation.current = exit;
    exit.start(({ finished }) => { if (finished) onDismiss(); });
  }, [onDismiss, progress, reduced]);

  useEffect(() => {
    if (screenReader) {
      AccessibilityInfo.announceForAccessibility(`Guest response. ${item.guestName} ${replyText(item.status)}. ${item.invitationTitle}.`);
      return;
    }
    const timer = setTimeout(dismiss, DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [dismiss, item, screenReader]);

  return <View pointerEvents="box-none" style={[styles.position, { top: insets.top + 8 }]}>
    <Animated.View style={[styles.banner, {
      opacity: progress,
      transform: [
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) },
        { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [.98, 1] }) },
      ],
    }]}>
      <Pressable accessibilityRole="button"
        accessibilityLabel={`Guest response. ${item.guestName} ${replyText(item.status)}. ${item.invitationTitle}. Open guest list.`}
        onPress={() => { onDismiss(); onOpen(item.invitationId, item.id); }} style={styles.main}>
        <View style={styles.icon}><WorkspaceIcon name="bell" color={colors.accentText} size={22} /></View>
        <View style={styles.copy}>
          <Text style={styles.label}>Guest response</Text>
          <Text style={styles.title} numberOfLines={1}>{item.guestName} {replyText(item.status)}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{item.invitationTitle}</Text>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={dismiss} style={styles.close}>
        <WorkspaceIcon name="close" color={colors.muted} size={18} />
      </Pressable>
    </Animated.View>
  </View>;
}

/** Show only responses discovered after the initial inbox load. */
export default function FloatingHostNotification({ notifications, loaded, visible, onOpen }: {
  notifications: HostNotification[]; loaded: boolean; visible: boolean;
  onOpen: (id: string, noticeId: string) => void;
}) {
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<HostNotification[]>([]);
  useEffect(() => {
    if (!loaded) return;
    if (!seen.current) {
      seen.current = new Set(notifications.map(item => item.id));
      return;
    }
    const fresh = notifications.filter(item => !seen.current!.has(item.id));
    notifications.forEach(item => seen.current!.add(item.id));
    const unread = fresh.filter(item => !item.readAt).reverse();
    if (unread.length) {
      // Defer the update so polling and rendering remain independent.
      void Promise.resolve().then(() => setQueue(current => [...current, ...unread].slice(-5)));
    }
  }, [loaded, notifications]);
  const dismiss = useCallback(() => setQueue(current => current.slice(1)), []);
  const first = queue[0];
  return visible && first ? <Banner key={first.id} item={first} onDismiss={dismiss} onOpen={onOpen} /> : null;
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: 12, right: 12, zIndex: 1000, elevation: 16, alignItems: 'center' },
  banner: { width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18,
    shadowColor: '#211d18', shadowOpacity: .17, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 8 },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.paperAlt, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: fonts.ui, fontSize: 11, color: colors.accentText, fontWeight: '600' },
  title: { fontFamily: fonts.ui, fontSize: 16, color: colors.ink, fontWeight: '600' },
  subtitle: { fontFamily: fonts.ui, fontSize: 13, color: colors.muted },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 4 },
});
