import InlineFeedback from './InlineFeedback';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { ListSkeleton, MotionReveal } from './WorkspaceMotion';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from './api';
import { designerApi, type Design } from './designer-api';
import { CardArtwork, EnvelopeArtwork } from './StationeryPreview';
import WebStationeryPreview from './WebStationeryPreview';
import EnvelopeOpeningPreview from './EnvelopeOpeningPreview';
import { workspaceNavigation, workspaceTheme as theme } from './workspace-theme';

const c = theme.colors;

/** Browse the same catalog used by the web workspace before starting a draft. */
export default function DesignGallery({ token, onStart, onExpired }: {
  token: string; onStart: (slug: string) => void; onExpired: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const tileWidth = Math.max(80, Math.min(160, (width - 104) / 2));
  const [designs, setDesigns] = useState<Design[]>([]);
  const [selected, setSelected] = useState<Design | null>(null);
  const [side, setSide] = useState<'card' | 'envelope' | 'opening'>('card');
  const [reduced, setReduced] = useState(true);
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; listener.remove(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    designerApi.catalog(token, controller.signal).then(result => {
      if (!controller.signal.aborted) setDesigns(result.designs);
    }).catch(problem => {
      if (controller.signal.aborted) return;
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      else setError(problem instanceof Error ? problem.message : 'Could not load designs.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, attempt, onExpired]);
  const categories = useMemo(() => ['All', ...new Set(designs.map(d => d.category))], [designs]);
  const filtered = useMemo(() => designs.filter(d => (category === 'All' || d.category === category) &&
    `${d.name} ${d.category}`.toLowerCase().includes(query.trim().toLowerCase())), [designs, category, query]);
  const catalog = useMemo(() => filtered.map(d => ({ ...d, card: { ...d.card, layers: d.layers ?? d.card.layers } })), [filtered]);
  const list = <FlatList data={filtered} keyExtractor={d => d.slug} numColumns={2} columnWrapperStyle={styles.columns}
      style={{ width: Math.max(100, width - 44), height: Math.max(260, height - 290) }}
      contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled"
      ListEmptyComponent={!loading && !error ? <Text style={styles.description}>No designs match your search.</Text> : undefined}
      renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`Preview ${item.name}`}
        onPress={() => { setSide('card'); setSelected(item); }} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
        <CardArtwork card={{ ...item.card, layers: item.layers }} width={tileWidth} designSlug={item.slug} />
        <Text style={styles.name}>{item.name}</Text><Text style={styles.description}>{item.category}</Text>
      </Pressable>} />;
  return <View style={styles.root}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Designs</Text>
        <Text style={styles.description}>Every design is included. Choose one to start a draft.</Text>
        <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Search designs" value={query} onChangeText={setQuery} placeholder="Search designs"
          placeholderTextColor={c.muted} style={styles.input} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {categories.map(cat => <Pressable key={cat} accessibilityRole="button" accessibilityState={{ selected: category === cat }}
            onPress={() => setCategory(cat)} style={[styles.chip, category === cat && styles.activeChip]}>
            <Text style={[styles.chipText, category === cat && styles.activeText]}>{cat}</Text>
          </Pressable>)}
        </ScrollView>
        {!loading && !error ? <Text style={styles.description}>{filtered.length} designs</Text> : null}
        {loading ? <ListSkeleton kind="designs" /> : null}
        {error ? <><InlineFeedback tone="error">{error}</InlineFeedback>
          <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setError(null); setAttempt(n => n + 1); }}><Text style={styles.link}>Try again</Text></Pressable></> : null}
      </View>
      {!loading && !error && !filtered.length ? <View style={styles.empty}>
        <Text style={styles.name}>No matching designs</Text>
        <Text style={styles.description}>Try another search or category.</Text>
        <Pressable accessibilityRole="button" style={styles.close} onPress={() => { setQuery(''); setCategory('All'); }}>
          <Text style={styles.link}>Clear filters</Text>
        </Pressable>
      </View> : !loading && !error && <WebStationeryPreview mode="gallery" width={Math.max(100, width - 44)}
        height={Math.max(260, height - 290)} catalog={catalog} onSelectDesign={slug => {
          const design = filtered.find(d => d.slug === slug);
          if (design) { setSide('card'); setSelected(design); }
        }} fallback={list} />}
    <Modal visible={!!selected} animationType={reduced ? 'none' : 'fade'} onRequestClose={() => setSelected(null)}>
      <SafeAreaView style={styles.modal}>
        {selected ? <FloatingBackFrame label="Designs" onBack={() => setSelected(null)}>{onScroll =>
        <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[styles.modalContent, floatingBackSpacing]}>
          <Text accessibilityRole="header" style={styles.title}>{selected.name}</Text>
          <Text style={styles.description}>{selected.blurb}</Text>
          <View style={styles.switcher}>{(selected.envelope.enabled === false ? ['card'] as const : ['card', 'envelope', 'opening'] as const).map(part =>
            <Pressable key={part} accessibilityRole="button" accessibilityState={{ selected: side === part }} onPress={() => setSide(part)}
              style={[styles.chip, side === part && styles.activeChip]}><Text style={[styles.chipText, side === part && styles.activeText]}>{part === 'card' ? 'Card' : part === 'envelope' ? 'Envelope' : 'Opening'}</Text></Pressable>)}
          </View>
          <View style={styles.stage}><MotionReveal key={side}>{side === 'opening'
            ? <EnvelopeOpeningPreview envelope={selected.envelope} card={{ ...selected.card, layers: selected.layers ?? selected.card.layers }}
              host="" reduced={reduced} designSlug={selected.slug} backdrop={selected.backdrop} />
            : side === 'card'
            ? <WebStationeryPreview mode="card" card={{ ...selected.card, layers: selected.layers ?? selected.card.layers }} designSlug={selected.slug} backdrop={selected.backdrop}
              width={Math.min(width - 64, 270)} height={Math.min(width - 64, 270) * 1.4}
              fallback={<CardArtwork card={{ ...selected.card, layers: selected.layers ?? selected.card.layers }} width={Math.min(width - 64, 270)} designSlug={selected.slug} />} />
            : <WebStationeryPreview mode="envelope" envelope={selected.envelope} card={selected.card} designSlug={selected.slug} backdrop={selected.backdrop}
              recipient="Guest name" width={Math.min(width - 64, 300)} height={Math.min(width - 64, 300) * .7}
              fallback={<EnvelopeArtwork envelope={selected.envelope} width={Math.min(width - 64, 300)} recipient="Guest name" />} />}</MotionReveal></View>
          <Pressable accessibilityRole="button" onPress={() => { const slug = selected.slug; setSelected(null); onStart(slug); }} style={styles.primary}>
            <Text style={styles.activeText}>Use this design</Text>
          </Pressable>
        </ScrollView>}</FloatingBackFrame> : null}
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 22, paddingTop: 18, gap: 12 },
  listContent: { paddingBottom: workspaceNavigation.listClearance, gap: 10 },
  content: { padding: 22, paddingBottom: workspaceNavigation.contentClearance, gap: 12 },
  header: { gap: 12, marginBottom: 8 },
  title: { fontFamily: theme.fonts.display, fontSize: 32, fontWeight: '500', color: c.ink },
  description: { fontFamily: theme.fonts.ui, color: c.muted, fontSize: 15, lineHeight: 21 },
  input: { minHeight: 48, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 12, paddingHorizontal: 14, backgroundColor: c.surface, color: c.ink, fontFamily: theme.fonts.ui, fontSize: 16 },
  filters: { gap: 8, paddingVertical: 2 }, columns: { gap: 12, justifyContent: 'center' },
  chip: { paddingHorizontal: 14, minHeight: 48, justifyContent: 'center', borderWidth: 1, borderColor: c.lineStrong, borderRadius: 999 },
  activeChip: { backgroundColor: c.ink, borderColor: c.ink }, chipText: { color: c.ink, fontFamily: theme.fonts.ui, fontSize: 14 },
  activeText: { color: c.surface, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600' },
  tile: { flex: 1, alignItems: 'center', backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.line, padding: 12, gap: 5 },
  name: { color: c.ink, fontFamily: theme.fonts.display, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  pressed: { opacity: .75 }, modal: { flex: 1, backgroundColor: c.paper },
  modalContent: { padding: 22, gap: 14 }, close: { minHeight: 48, justifyContent: 'center' },
  link: { color: c.accentText, fontFamily: theme.fonts.ui, fontSize: 16 }, error: { color: c.danger },
  switcher: { flexDirection: 'row', gap: 8 }, stage: { alignItems: 'center', justifyContent: 'center', paddingVertical: 20, backgroundColor: c.paperAlt, borderRadius: 16 },
  primary: { minHeight: 48, borderRadius: 999, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', padding: 24, gap: 6 },
});
