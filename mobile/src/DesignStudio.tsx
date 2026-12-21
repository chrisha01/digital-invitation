import InlineFeedback from './InlineFeedback';
import DirectionalChevron from './DirectionalChevron';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, Animated, BackHandler, FlatList, Keyboard, Modal, Pressable, ScrollView,
  StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { ContentSkeleton } from './WorkspaceMotion';
import { ApiError } from './api';
import { designerApi, type Design, type DesignState, type EnvelopeOptions, type EnvelopeStyle, type BackdropStyle, type CardOptions, type CardStyle, type DesignOptions } from './designer-api';
import { CardArtwork, EnvelopeArtwork, previewCard } from './StationeryPreview';
import StationeryLayoutEditor from './StationeryLayoutEditor';
import StationeryEnvelopeEditor from './StationeryEnvelopeEditor';
import EnvelopeOpeningPreview from './EnvelopeOpeningPreview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { workspaceTheme } from './workspace-theme';
import WorkspaceBackdrop from './WorkspaceBackdrop';
import WebStationeryPreview from './WebStationeryPreview';

const c = workspaceTheme.colors;

type Props = { id: string; token: string; onBack: () => void; onExpired: () => void };
type Side = 'card' | 'envelope';
type LayoutTab = 'Text' | 'Paper' | 'Backdrop';
type EnvelopeTab = 'Paper' | 'Details' | 'Opening';

/** The artwork stays visible while its text can be selected directly. */
function EditableCardStage({ card, width, designSlug, onSelect }: { card: CardStyle; width: number; designSlug: string; onSelect: (id: string) => void }) {
  const height = width * 1.4;
  return <View style={{ width, height }}>
    <CardArtwork card={card} width={width} designSlug={designSlug} />
    {(card.layers ?? []).map((layer, index) => {
      if (layer.visible === false || !layer.text) return null;
      const left = Math.max(0, Math.min(width - 1, width * layer.x / 100));
      const top = Math.max(0, Math.min(height - 1, height * layer.y / 100));
      const id = layer.id || 'layer_' + index;
      return <Pressable key={id} accessibilityRole="button" accessibilityLabel={'Edit ' + layer.name}
        onPress={() => onSelect(id)} style={{ position: 'absolute', left, top,
          width: Math.min(width - left, Math.max(20, width * layer.width / 100)),
          height: Math.min(height - top, Math.max(19, width * layer.size / 100 * (layer.lineHeight || 1.35) * 1.5)),
        }} />;
    })}
  </View>;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; listener.remove(); };
  }, []);
  return reduced;
}

export default function DesignStudio({ id, token, onBack, onExpired }: Props) {
  const { width, height } = useWindowDimensions();
  const [designs, setDesigns] = useState<Design[]>([]);
  const [current, setCurrent] = useState<DesignState | null>(null);
  const [selected, setSelected] = useState('');
  const [side, setSide] = useState<Side>('card');
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [options, setOptions] = useState<EnvelopeOptions>({});
  const [cardOptions, setCardOptions] = useState<CardOptions>({});
  const [backdropOptions, setBackdropOptions] = useState<Partial<BackdropStyle> & { removeImage?: boolean }>({});
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [layoutTab, setLayoutTab] = useState<LayoutTab>('Text');
  const [envelopeTab, setEnvelopeTab] = useState<EnvelopeTab>('Paper');
  const [layerId, setLayerId] = useState<string | undefined>();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [galleryHeight, setGalleryHeight] = useState(0);
  const [host, setHost] = useState('');
  const [attempt, setAttempt] = useState(0);
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const list = useRef<FlatList<Design>>(null);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    void Promise.all([designerApi.catalog(token, signal), designerApi.current(id, token, signal)])
      .then(([catalog, state]) => {
      if (signal.aborted) return;
      setDesigns(catalog.designs); setCurrent(state.design); setSelected(state.design.designSlug);
      setHost(state.invitation.host || '');
    }).catch((problem: unknown) => {
      if (signal.aborted) return;
      if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
      setError(problem instanceof Error ? problem.message : 'Could not load designs.');
    }).finally(() => { if (!signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, token, onExpired, attempt]);

  const choice = useMemo(() => designs.find(item => item.slug === selected) ??
    (current && selected === current.designSlug ? {
      slug: selected, name: 'Current design', category: 'Saved', blurb: '',
      card: current.card, envelope: current.envelope, backdrop: current.backdrop, heading: '', body: '',
    } : undefined), [designs, selected, current]);
  const categories = useMemo(() => ['All', ...Array.from(new Set(designs.map(item => item.category)))], [designs]);
  const visible = useMemo(() => designs.filter(item =>
    (category === 'All' || item.category === category) &&
    (item.name + ' ' + item.category + ' ' + item.blurb).toLowerCase().includes(search.trim().toLowerCase())
  ), [designs, category, search]);
  const galleryCatalog = useMemo(() => visible.map(item => ({
    ...item, card: current ? previewCard(item, current) : { ...item.card, layers: item.layers ?? item.card.layers },
  })), [visible, current]);
  const baseEnvelope: EnvelopeStyle | undefined = current && choice
    ? selected === current.designSlug ? current.envelope : { ...choice.envelope, enabled: current.envelope.enabled }
    : undefined;
  const stageEnvelope: EnvelopeStyle | undefined = baseEnvelope ? { ...baseEnvelope, ...options } : undefined;
  const changes = Object.fromEntries(Object.entries(options).filter(([key, value]) =>
    baseEnvelope?.[key as keyof EnvelopeStyle] !== value)) as EnvelopeOptions;
  const designOptions: DesignOptions = {
    ...(Object.keys(cardOptions).length ? { card: cardOptions } : {}),
    ...(Object.keys(backdropOptions).length ? { backdrop: backdropOptions } : {}),
  };
  const dirty = Boolean(current && selected && (current.designSlug !== selected ||
    Object.keys(changes).length || Object.keys(designOptions).length));
  function choose(design: Design) {
    Keyboard.dismiss();
    if (selected === design.slug) { setBrowsing(false); return; }
    const select = () => {
      setSelected(design.slug); setSaved(false); setError(null); setBrowsing(false);
      setCardOptions({}); setBackdropOptions({});
      setOptions(previous => previous.enabled === undefined ? {} : { enabled: previous.enabled });
      if (!reduced) {
        opacity.stopAnimation(); opacity.setValue(.65);
        Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      }
    };
    if (Object.keys(cardOptions).length || Object.keys(backdropOptions).length) {
      Alert.alert('Change template?', 'Your unsaved layout edits will be discarded.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Change template', style: 'destructive', onPress: select },
      ]);
    } else select();
  }
  const leave = useCallback(() => {
    if (!dirty) { onBack(); return; }
    Alert.alert('Discard this selection?', 'Your saved invitation will stay as it is.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onBack },
    ]);
  }, [dirty, onBack]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (browsing) setBrowsing(false);
      else if (!saving) leave();
      return true;
    });
    return () => subscription.remove();
  }, [browsing, leave, saving]);
  async function apply() {
    if (!dirty || saving || !current?.revision || conflict) return;
    setSaving(true); setError(null);
    try {
      const result = await designerApi.apply(id, token, selected, current.revision, Object.keys(changes).length ? changes : undefined,
        Object.keys(designOptions).length ? designOptions : undefined);
      setCurrent(result.design); setSelected(result.design.designSlug); setSaved(true); setOptions({});
      setCardOptions({}); setBackdropOptions({});
      setHost(result.invitation.host || '');
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
      if (problem instanceof ApiError && problem.status === 409) {
        setConflict(true); setError('This invitation changed elsewhere. Reload the latest design to continue.'); return;
      }
      setError(problem instanceof Error ? problem.message : 'Could not save the design.');
    } finally { setSaving(false); }
  }
  async function reloadLatest() {
    setSaving(true); setError(null);
    try {
      const result = await designerApi.current(id, token);
      setCurrent(result.design); setSelected(result.design.designSlug); setHost(result.invitation.host || '');
      setOptions({}); setCardOptions({}); setBackdropOptions({}); setConflict(false); setSaved(false);
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
      setError(problem instanceof Error ? problem.message : 'Could not reload the design.');
    } finally { setSaving(false); }
  }
  function confirmReload() {
    Alert.alert('Reload the latest design?', 'Your unsaved edits will be discarded.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Discard and reload', style: 'destructive', onPress: () => void reloadLatest() },
    ]);
  }
  function confirmApply() {
    Alert.alert('Apply this design?', current?.designSlug === selected
      ? 'Your layout and envelope edits will be saved.'
      : 'Card, envelope and backdrop styling will update. Your wording and uploaded photos are kept.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Apply design', onPress: () => void apply() },
    ]);
  }
  const stageCard = current && choice ? { ...previewCard(choice, current), ...cardOptions } : null;
  const backdrop = current && choice
    ? { ...(selected === current.designSlug ? current.backdrop : choice.backdrop), ...backdropOptions,
      imageSource: backdropOptions.removeImage ? undefined : current.backdrop.imageSource } : null;
  const stageWidth = Math.max(80, Math.min(width - 64, height * .48 / 1.4, 280));
  const envelopeWidth = Math.max(100, Math.min(width - 64, height * .30 / .7, 330));
  const columns = width >= 350 ? 2 : 1;
  const tileWidth = (width - 32 - (columns - 1) * 12) / columns;
  function editCard(tab: LayoutTab, layer?: string) {
    setLayoutTab(tab); setLayerId(layer); setLayoutOpen(true);
  }
  function editEnvelope(tab: EnvelopeTab) {
    setEnvelopeTab(tab); setOptionsOpen(true);
  }

  if (browsing && current) return <FloatingBackFrame label="Studio" onBack={() => setBrowsing(false)}>{onScroll => <View style={s.root}>
    <View style={[s.pageHeader, floatingBackSpacing]}>
      <Text accessibilityRole="header" style={s.title}>Design collection</Text>
    </View>
    <View style={s.catalogHead}>
      <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" value={search} onChangeText={setSearch} placeholder="Search designs" placeholderTextColor="#756b60"
        accessibilityLabel="Search designs" style={s.search} clearButtonMode="while-editing" />
    </View>
    <ScrollView horizontal style={s.categoryScroller} showsHorizontalScrollIndicator={false} contentContainerStyle={s.categories}
      keyboardShouldPersistTaps="handled">
      {categories.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: category === item }}
        onPress={() => { setCategory(item); list.current?.scrollToOffset({ offset: 0, animated: false }); }}
        style={[s.chip, category === item && s.chipActive]}>
        <Text style={[s.chipText, category === item && s.chipTextActive]}>{item}</Text>
      </Pressable>)}
    </ScrollView>
    {!visible.length ? <View style={s.offState}>
      <Text style={s.choiceName}>No matching designs</Text>
      <Pressable accessibilityRole="button" style={s.stageAction} onPress={() => { setSearch(''); setCategory('All'); }}>
        <Text style={s.backText}>Clear filters</Text>
      </Pressable>
    </View> : <View style={s.galleryViewport} onLayout={event => setGalleryHeight(Math.round(event.nativeEvent.layout.height))}>
      {galleryHeight > 0 && <WebStationeryPreview mode="gallery" width={Math.max(100, width - 32)} height={galleryHeight}
      catalog={galleryCatalog} selected={selected} side={side} host={host} reduced={reduced} onScroll={onScroll}
      onSelectDesign={slug => { const design = visible.find(d => d.slug === slug); if (design) choose(design); }}
      fallback={<FlatList key={columns} ref={list} data={visible} numColumns={columns} keyExtractor={item => item.slug}
      style={{ width: Math.max(100, width - 32), height: galleryHeight }}
      keyboardShouldPersistTaps="handled" contentContainerStyle={s.grid} onScroll={onScroll} scrollEventThrottle={16}
      columnWrapperStyle={columns === 2 ? s.columns : undefined} initialNumToRender={6} windowSize={5}
      ListEmptyComponent={<Text style={s.empty}>No designs match your search.</Text>}
      renderItem={({ item }) => {
        const active = selected === item.slug;
        const mini = previewCard(item, current);
        return <Pressable accessibilityRole="button" accessibilityLabel={item.name + ', ' + item.category}
          accessibilityState={{ selected: active }} onPress={() => choose(item)}
          style={[s.tile, { width: tileWidth }, active && s.tileActive]}>
          <View style={[s.thumbnail, { backgroundColor: item.backdrop.color1 }]}>
            {side === 'card' ? <CardArtwork card={mini} width={62} designSlug={item.slug} />
              : <EnvelopeArtwork envelope={item.envelope} monogram={host} width={Math.min(tileWidth - 32, 145)} />}
          </View>
          <Text numberOfLines={2} style={s.tileName}>{item.name}</Text>
          <Text style={s.tileMeta}>{item.category}{item.newTemplate ? ' · New' : ''}{active ? ' · Selected' : ''}</Text>
        </Pressable>;
      }} />} />}</View>}
  </View>}</FloatingBackFrame>;

  return <FloatingBackFrame label="Invitation" onBack={leave} disabled={saving}>{onScroll => <View style={s.root}>
    <View style={[s.pageHeader, floatingBackSpacing]}>
      <Text accessibilityRole="header" style={s.title}>Design studio</Text>
    </View>
    {loading ? <View style={{ paddingHorizontal: 18 }}><ContentSkeleton kind="studio" label="Loading design studio" /></View>
      : !current || !choice ? <View style={s.center}>
        <InlineFeedback tone="error">{error || 'No designs available.'}</InlineFeedback>
        <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setError(null); setAttempt(n => n + 1); }} style={s.retry}>
          <Text style={s.backText}>Try again</Text>
        </Pressable>
      </View> : <>
      <ScrollView style={s.scroller} contentContainerStyle={s.studioContent} onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled">
        <View style={s.segment} accessibilityRole="tablist">
          {(['card', 'envelope'] as Side[]).map(item => <Pressable key={item} accessibilityRole="tab"
            accessibilityState={{ selected: side === item }} onPress={() => setSide(item)}
            style={[s.segmentItem, side === item && s.segmentActive]}>
            <Text style={[s.segmentText, side === item && s.segmentTextActive]}>{item === 'card' ? 'Card' : 'Envelope'}</Text>
          </Pressable>)}
        </View>
        <View style={[s.stage, { backgroundColor: backdrop?.color1 || '#e9e1d2' }]}>
          {backdrop ? <WorkspaceBackdrop backdrop={backdrop} /> : null}
          <Animated.View style={{ opacity }}>
            {side === 'card' && stageCard ? <WebStationeryPreview mode="card" card={stageCard}
              designSlug={choice?.slug ?? selected} backdrop={backdrop ?? undefined} reduced={reduced}
              width={stageWidth} height={stageWidth * 1.4} onSelectLayer={id => editCard('Text', id)}
              fallback={<EditableCardStage card={stageCard} width={stageWidth} designSlug={choice?.slug ?? selected} onSelect={id => editCard('Text', id)} />} />
              : stageEnvelope?.enabled === false ? <View style={s.offState}>
                <Text style={s.choiceName}>Envelope off</Text><Text style={s.choiceMeta}>Turn it on in settings</Text>
              </View> : stageEnvelope ? <WebStationeryPreview mode="envelope" envelope={stageEnvelope} card={stageCard ?? undefined}
                designSlug={choice?.slug ?? selected} host={host} backdrop={backdrop ?? undefined} reduced={reduced}
                width={envelopeWidth} height={envelopeWidth * .7}
                fallback={<EnvelopeArtwork envelope={stageEnvelope} monogram={host} width={envelopeWidth} />} /> : null}
          </Animated.View>
          {side === 'card' ? <Text style={s.stageHint}>Tap a line to edit it</Text> : null}
        </View>
        <View style={s.selection}>
          <View style={s.actionCopy}>
            <Text style={s.choiceName}>{choice.name}</Text>
            <Text style={s.choiceMeta}>{dirty ? 'Not applied' : 'Current design'}</Text>
          </View>
          {(side === 'card' || stageEnvelope?.enabled !== false) ? <Pressable accessibilityRole="button"
            onPress={() => setPreviewOpen(true)} style={s.stageAction}><Text style={s.backText}>Preview</Text></Pressable> : null}
        </View>
        <View style={s.toolStrip}>
          <Text accessibilityRole="header" style={s.sectionTitle}>Editing tools</Text>
          <View style={s.toolButtons}>
            {(side === 'card' ? ['Text', 'Paper', 'Backdrop'] as const : ['Paper', 'Details', 'Opening'] as const).map(tool =>
              <Pressable key={tool} accessibilityRole="button" onPress={() => {
                if (side === 'card') editCard(tool as LayoutTab);
                else editEnvelope(tool as EnvelopeTab);
              }} style={({ pressed }) => [s.toolButton, pressed && s.disabled]}>
                <Text style={s.segmentText}>{tool === 'Paper' && side === 'card' ? 'Colours' : tool}</Text>
              </Pressable>)}
          </View>
          <Pressable accessibilityRole="button" onPress={() => setBrowsing(true)} style={s.stageAction}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={s.backText}>Browse designs</Text>
              <DirectionalChevron direction="right" color={c.accentText} /></View>
          </Pressable>
        </View>
        {((current.hasPhoto && !current.card.photoSource) || (current.hasPortrait && !current.card.portraitSource))
          ? <Text style={s.photoHint}>Some existing images can’t be previewed here. They’ll be kept when you save.</Text> : null}
      </ScrollView>
      {dirty || saving || error || conflict || saved ? <View style={s.footer}>
        {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
        {conflict ? <Pressable accessibilityRole="button" disabled={saving} onPress={confirmReload} style={s.optionButton}>
          <Text style={s.backText}>Discard edits and reload</Text>
        </Pressable> : null}
        {saved ? <InlineFeedback tone="success">Design saved.</InlineFeedback> : null}
        {dirty || saving ? <Pressable accessibilityRole="button" disabled={saving || !dirty || conflict || !current.revision} onPress={confirmApply}
          style={[s.apply, (saving || !dirty || conflict || !current.revision) && s.disabled]}>
          <Text style={s.applyText}>{saving ? 'Applying…' : 'Apply design'}</Text>
        </Pressable> : null}
      </View> : null}
        {optionsOpen && stageEnvelope ? <StationeryEnvelopeEditor envelope={stageEnvelope} host={host} designSlug={choice?.slug ?? selected} initialTab={envelopeTab}
          reduced={reduced} onClose={() => setOptionsOpen(false)} onDone={patch => {
            setOptions(previous => ({ ...previous, ...patch })); setOptionsOpen(false); setSaved(false); setError(null);
          }} /> : null}
        {layoutOpen && stageCard && backdrop ? <StationeryLayoutEditor visible card={stageCard} backdrop={backdrop} designSlug={choice?.slug ?? selected}
          initialTab={layoutTab} initialLayerId={layerId}
          hasBackdropImage={current.hasBackdropImage && !backdropOptions.removeImage} reduced={reduced} onClose={() => setLayoutOpen(false)}
          onDone={(card, paper) => {
            setCardOptions(previous => ({ ...previous, ...card })); setBackdropOptions(previous => ({ ...previous, ...paper }));
            setLayoutOpen(false); setSaved(false); setError(null);
          }} /> : null}
        <Modal visible={previewOpen} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={() => setPreviewOpen(false)}>
          <SafeAreaView style={s.previewBackdrop} edges={['top', 'bottom', 'left', 'right']}>
            <View style={s.previewHeader}>
              <Text accessibilityRole="header" style={s.previewTitle}>{side === 'envelope' ? 'Envelope preview' : 'Card preview'}</Text>
              <Pressable accessibilityRole="button" onPress={() => setPreviewOpen(false)} style={s.closePreview}>
                <Text style={s.applyText}>Close</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={s.previewScroll} keyboardShouldPersistTaps="handled">
            {side === 'envelope' && stageEnvelope && stageCard
              ? <EnvelopeOpeningPreview envelope={stageEnvelope} card={stageCard} host={host} reduced={reduced} backdrop={backdrop ?? undefined} designSlug={choice?.slug ?? selected} />
              : <View style={[s.previewPanel, { backgroundColor: backdrop?.color1 || '#e9e1d2' }]}>
                {stageCard ? <WebStationeryPreview mode="card" card={stageCard} designSlug={choice?.slug ?? selected}
                  backdrop={backdrop ?? undefined} reduced={reduced}
                  width={Math.max(80, Math.min(width - 64, (height - 150) / 1.4, 320))}
                  height={Math.max(80, Math.min(width - 64, (height - 150) / 1.4, 320)) * 1.4}
                  fallback={<CardArtwork card={stageCard} width={Math.min(width - 64, (height - 150) / 1.4, 320)} designSlug={choice?.slug ?? selected} />} /> : null}
              </View>}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      </>}
  </View>}</FloatingBackFrame>;
}

const s = StyleSheet.create({
  stageAction: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' },
  stageHint: { color: c.ink, backgroundColor: c.surface, fontFamily: workspaceTheme.fonts.ui,
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, marginTop: 10, fontSize: 13 },
  root: { flex: 1, backgroundColor: c.paper },
  pageHeader: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 10, alignItems: 'flex-start', gap: 2 },
  scroller: { flex: 1 },
  studioContent: { paddingHorizontal: 16, paddingBottom: 18, gap: 10 },
  actionList: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 14, overflow: 'hidden' },
  toolStrip: { gap: 8 },
  toolButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toolButton: { minHeight: 48, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: c.lineStrong,
    backgroundColor: c.surface, justifyContent: 'center' },
  actionRow: { minHeight: 60, paddingHorizontal: 15, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  lastActionRow: { borderBottomWidth: 0 },
  actionCopy: { flex: 1, gap: 3 },
  actionTitle: { fontFamily: workspaceTheme.fonts.ui, color: c.ink, fontSize: 16, fontWeight: '600' },
  actionDescription: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 15, lineHeight: 22 },
  actionArrow: { color: c.accentText, fontSize: 24 },
  header: { paddingHorizontal: 18, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: { minHeight: 48, justifyContent: 'center' },
  backText: { fontFamily: workspaceTheme.fonts.ui, fontSize: 15, fontWeight: '600', color: c.accentText },
  title: { fontFamily: workspaceTheme.fonts.display, color: c.ink, fontSize: 24 },
  segment: { alignSelf: 'center', flexDirection: 'row', padding: 3, backgroundColor: c.paperAlt, borderRadius: 24, marginBottom: 8 },
  segmentItem: { minHeight: 48, minWidth: 92, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  segmentActive: { backgroundColor: c.ink },
  segmentText: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 15, fontWeight: '600' },
  segmentTextActive: { color: c.surface },
  stage: { padding: 16, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  expandLabel: { position: 'absolute', right: 10, bottom: 9, color: '#514638', backgroundColor: c.surface, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4, fontSize: 11 },
  photoHint: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 14, lineHeight: 20, paddingHorizontal: 20, paddingTop: 5 },
  offState: { alignItems: 'center', gap: 6 },
  selection: { paddingHorizontal: 4, paddingTop: 4, paddingBottom: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  choiceName: { fontFamily: workspaceTheme.fonts.ui, color: c.ink, fontWeight: '700', fontSize: 17, flexShrink: 1 },
  choiceMeta: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 14, flexShrink: 1 },
  catalogHead: { paddingHorizontal: 18, gap: 7, paddingBottom: 6 },
  sectionTitle: { fontFamily: workspaceTheme.fonts.ui, fontSize: 17, color: c.ink, fontWeight: '600' },
  search: { minHeight: 48, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1, borderColor: c.line, color: c.ink, backgroundColor: c.surface },
  categoryScroller: { flexGrow: 0, flexShrink: 0, height: 60 },
  categories: { paddingHorizontal: 18, gap: 7, paddingVertical: 4, alignItems: 'center' },
  galleryViewport: { flex: 1, minHeight: 0, alignItems: 'center' },
  chip: { minHeight: 48, paddingHorizontal: 13, justifyContent: 'center', borderRadius: 22, borderWidth: 1, borderColor: c.lineStrong },
  chipActive: { backgroundColor: c.ink, borderColor: c.ink },
  chipText: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: c.surface },
  grid: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 10 },
  columns: { gap: 12 },
  tile: { borderWidth: 1, borderColor: c.line, padding: 7, borderRadius: 14, backgroundColor: c.surface },
  tileActive: { borderColor: c.accentText, borderWidth: 2, padding: 6 },
  thumbnail: { height: 95, borderRadius: 9, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tileName: { fontFamily: workspaceTheme.fonts.ui, fontSize: 14, color: c.ink, fontWeight: '700', marginTop: 6 },
  tileMeta: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 14, marginTop: 2 },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, gap: 5, borderTopWidth: 1, borderTopColor: c.line },
  apply: { minHeight: 48, borderRadius: 24, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontFamily: workspaceTheme.fonts.ui, color: c.surface, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: .45 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  retry: { minHeight: 48, justifyContent: 'center' },
  error: { fontFamily: workspaceTheme.fonts.ui, color: c.danger, fontSize: 14 },
  success: { fontFamily: workspaceTheme.fonts.ui, color: '#315643', fontSize: 14, fontWeight: '600' },
  hint: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 14, lineHeight: 20 },
  empty: { color: c.muted, padding: 12 },
  optionRow: { paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  optionButton: { minHeight: 48, justifyContent: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  sheet: { backgroundColor: c.surface, padding: 22, paddingBottom: 34, borderTopLeftRadius: 22, borderTopRightRadius: 22, gap: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  optionLabel: { fontFamily: workspaceTheme.fonts.ui, fontSize: 16, color: c.ink, fontWeight: '600' },
  sealChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  previewBackdrop: { flex: 1, backgroundColor: '#29251fc9' },
  previewHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, gap: 12 },
  previewTitle: { fontFamily: workspaceTheme.fonts.ui, color: c.surface, fontSize: 19, fontWeight: '600', flexShrink: 1 },
  previewScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 16, paddingBottom: 32, gap: 12 },
  previewPanel: { padding: 12, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  closePreview: { minHeight: 48, paddingHorizontal: 20, backgroundColor: c.ink, borderRadius: 24, justifyContent: 'center' },
});
