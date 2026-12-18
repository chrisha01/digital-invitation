import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import WorkspaceIcon, { type WorkspaceIconName } from './WorkspaceIcon';
import Pressable from './IconInteraction';
import { useReducedMotion } from './WorkspaceMotion';
import { workspaceTheme as theme } from './workspace-theme';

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
const storageKey = 'gatherly.whats-new.read.v1';

export function useWhatsNew() {
  const [readId, setReadId] = useState<string | null | undefined>(undefined);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(storageKey).then(value => { if (active) setReadId(value); })
      .catch(() => { if (active) setReadId(null); });
    return () => { active = false; };
  }, []);
  const unread = readId !== undefined && readId !== releases[0].id;
  function close() {
    setManual(false);
    setReadId(releases[0].id);
    void SecureStore.setItemAsync(storageKey, releases[0].id).catch(() => undefined);
  }
  return { unread, open: (eligible: boolean) => manual || (eligible && unread), show: () => setManual(true), close };
}

export default function WhatsNewModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const reduced = useReducedMotion();
  return <Modal visible={visible} transparent animationType={reduced === false ? 'fade' : 'none'} onRequestClose={onClose}>
    <View style={s.overlay}>
      <Pressable accessibilityLabel="Dismiss What’s new" accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={onClose} />
      <SafeAreaView edges={['bottom', 'left', 'right']} style={s.sheet}>
        <View style={s.header}>
          <View style={s.headingCopy}>
            <Text accessibilityRole="header" style={s.title}>What’s new</Text>
            <Text style={s.subtitle}>Updates to Gatherly</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close What’s new" onPress={onClose} style={s.close}>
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
        <View style={s.footer}><Pressable accessibilityRole="button" onPress={onClose} style={s.done}>
          <Text style={s.doneText}>Got it</Text>
        </Pressable></View>
      </SafeAreaView>
    </View>
  </Modal>;
}

const c = theme.colors;
const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(33,29,24,0.42)' },
  sheet: { maxHeight: '85%', backgroundColor: c.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, alignSelf: 'center', width: '100%', maxWidth: 560, overflow: 'hidden' },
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
