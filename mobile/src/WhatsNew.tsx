import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import WorkspaceIcon, { type WorkspaceIconName } from './WorkspaceIcon';
import Pressable from './IconInteraction';
import { useReducedMotion, workspaceMotion } from './WorkspaceMotion';
import { workspaceTheme as theme } from './workspace-theme';
import { readWhatsNew, saveWhatsNew, type WhatsNewState } from './whats-new-state';

// Add a new entry at the top and change its id to notify users once on that device.
const releases: { id: string; title: string; items: { icon: WorkspaceIconName; title: string; text: string }[] }[] = [
  { id: 'guide-navigation', title: 'A smoother workspace', items: [
    { icon: 'designs', title: 'Smoother navigation', text: 'The active highlight slides between tabs as you switch pages.' },
    { icon: 'layers', title: 'Clearer plan options', text: 'Compare Letter and Suite with refreshed cards and one-time pricing.' },
    { icon: 'check', title: 'A clearer setup guide', text: 'See unfinished tasks, missing details and the next action for your invitation.' },
  ] },
  { id: 'setup-progress', title: 'Invitation setup', items: [
    { icon: 'edit', title: 'Setup progress', text: 'Track event details, stationery, guests and sharing from the Setup guide.' },
    { icon: 'eye', title: 'Visual walkthrough', text: 'Preview the tools used in each setup step.' },
  ] },
];
const latest = releases[0].id;
export function useWhatsNew(userId: string | undefined, eligible: boolean) {
  const [record, setRecord] = useState<{ id: string; state: WhatsNewState } | null>(null);
  const [manual, setManual] = useState(false);
  const [autoFor, setAutoFor] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (userId) void readWhatsNew(userId).then(state => { if (active) setRecord({ id: userId, state }); })
      .catch(() => { if (active) setRecord({ id: userId, state: { readId: null, welcomePending: false } }); });
    return () => { active = false; };
  }, [userId]);
  const state = record && record.id === userId ? record.state : null;
  useEffect(() => {
    if (!userId || !eligible || !state?.welcomePending) return;
    const next = { readId: latest, welcomePending: false };
    let active = true;
    void saveWhatsNew(userId, next).then(() => {
      if (!active) return;
      setAutoFor(userId);
      setRecord({ id: userId, state: next });
    });
    return () => { active = false; };
  }, [userId, eligible, state]);
  const unread = Boolean(state && state.readId !== latest);
  function close() {
    setManual(false); setAutoFor(null);
    if (userId) {
      const next = { readId: latest, welcomePending: false };
      setRecord({ id: userId, state: next });
      void saveWhatsNew(userId, next);
    }
  }
  return { unread, visible: manual || Boolean(eligible && userId && autoFor === userId), show: () => setManual(true), close };
}

export default function WhatsNewModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const closing = useRef(false);
  useEffect(() => {
    if (!visible) { progress.setValue(0); closing.current = false; return; }
    if (reduced !== false) { progress.setValue(1); return; }
    const animation = Animated.timing(progress, { toValue: 1, duration: workspaceMotion.reveal,
      easing: workspaceMotion.easing, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [visible, reduced, progress]);
  function dismiss() {
    if (closing.current) return;
    closing.current = true;
    if (reduced !== false) { onClose(); return; }
    Animated.timing(progress, { toValue: 0, duration: 190, easing: workspaceMotion.easing,
      useNativeDriver: true }).start(({ finished }) => { if (finished) onClose(); });
  }
  return <Modal visible={visible} transparent animationType="none" onRequestClose={dismiss}>
    <View style={s.overlay}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.scrim, { opacity: progress }]} />
      <Pressable accessibilityLabel="Dismiss What’s new" accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={dismiss} />
      <Animated.View style={[s.sheet, { opacity: progress, transform: [{ translateY: progress.interpolate({
        inputRange: [0, 1], outputRange: [32, 0],
      }) }] }]}>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={s.sheetContent}>
        <View style={s.header}>
          <View style={s.headingCopy}>
            <Text accessibilityRole="header" style={s.title}>What’s new</Text>
            <Text style={s.subtitle}>Updates to Gatherly</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close What’s new" onPress={dismiss} style={s.close}>
            <WorkspaceIcon name="close" color={theme.colors.ink} size={22} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={s.content}>
          {releases.map((release, index) => <View key={release.id} style={s.release}>
            <Text style={s.releaseTitle}>{index === 0 ? 'Latest · ' : ''}{release.title}</Text>
            {release.items.map(item => <View key={item.title} style={s.item}>
              <View style={s.icon}><WorkspaceIcon name={item.icon} color={theme.colors.accentText} size={21} /></View>
              <View style={s.copy}><Text style={s.itemTitle}>{item.title}</Text><Text style={s.body}>{item.text}</Text></View>
            </View>)}
          </View>)}
        </ScrollView>
        <View style={s.footer}><Pressable accessibilityRole="button" onPress={dismiss} style={s.done}>
          <Text style={s.doneText}>Got it</Text>
        </Pressable></View>
      </SafeAreaView>
      </Animated.View>
    </View>
  </Modal>;
}

const c = theme.colors;
const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: 'rgba(33,29,24,0.42)' },
  sheet: { maxHeight: '85%', backgroundColor: c.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, alignSelf: 'center', width: '100%', maxWidth: 560, overflow: 'hidden' },
  sheetContent: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  headingCopy: { flex: 1, gap: 3 },
  title: { fontFamily: theme.fonts.brand, fontSize: 28, color: c.ink },
  subtitle: { fontFamily: theme.fonts.ui, fontSize: 15, color: c.muted },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 22, gap: 24 },
  release: { gap: 14 },
  releaseTitle: { color: c.accentText, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '700' },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.paperAlt },
  copy: { flex: 1, gap: 3 },
  itemTitle: { color: c.ink, fontFamily: theme.fonts.ui, fontSize: 17, fontWeight: '700' },
  body: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 21 },
  footer: { paddingHorizontal: 22, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  done: { minHeight: 48, borderRadius: 24, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  doneText: { color: c.surface, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '700' },
});
