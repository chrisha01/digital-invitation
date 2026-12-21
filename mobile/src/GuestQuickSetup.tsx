import { fetchWithDeadline } from './fetch-with-deadline';
import { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable,
  ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { apiOrigin } from './api';
import type { Design } from './designer-api';
import type { EventSuggestion } from '../../lib/ai-event';
import { CardArtwork } from './StationeryPreview';
import EventAssist from './EventAssist';
import InlineFeedback from './InlineFeedback';
import { workspaceTheme as theme } from './workspace-theme';

export type GuestSetupInput = {
  design: string; quickSetup: true; title: string; occasion: string;
  location: string; startsAt: string; timeZone: string; visibility: 'private';
  description?: string; dressCode?: string; guestInfo?: { giftNote: string };
};

/** Native setup UI. The enclosing WebView creates the draft so its private cookie stays with the editor. */
export default function GuestQuickSetup({ initialDesign, busy, connected, error, onCreate, onRetryConnection }: {
  initialDesign?: string; busy: boolean; connected: boolean; error: string;
  onCreate: (input: GuestSetupInput) => void; onRetryConnection: () => void;
}) {
  const { width } = useWindowDimensions();
  const [designs, setDesigns] = useState<Design[]>([]);
  const [selected, setSelected] = useState(initialDesign || 'gilded-arch');
  const [catalogError, setCatalogError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [browse, setBrowse] = useState(false);
  const [preview, setPreview] = useState(true);
  const [title, setTitle] = useState('');
  const [occasion, setOccasion] = useState('');
  const [location, setLocation] = useState('');
  const [aiDetails, setAiDetails] = useState<EventSuggestion | null>(null);
  const [date, setDate] = useState<Date | null>(null);
  const [pickerDate, setPickerDate] = useState(() => new Date());
  const [picker, setPicker] = useState<'ios' | 'date' | 'time' | null>(null);
  const [reduced, setReduced] = useState(true);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; listener.remove(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetchWithDeadline(apiOrigin() + '/api/mobile/designs', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Could not load card designs.');
        const data = await response.json() as { designs?: Design[] };
        if (!Array.isArray(data.designs) || !data.designs.length) throw new Error('No card designs are available.');
        if (controller.signal.aborted) return;
        setCatalogError('');
        setDesigns(data.designs);
        setSelected(value => data.designs!.some(item => item.slug === value) ? value : data.designs![0].slug);
      }).catch(problem => {
        if (!controller.signal.aborted) setCatalogError(problem instanceof Error ? problem.message : 'Could not load card designs.');
      });
    return () => controller.abort();
  }, [attempt]);
  const design = designs.find(item => item.slug === selected);
  const categories = useMemo(() => ['All', ...Array.from(new Set(designs.map(item => item.category)))], [designs]);
  const filtered = useMemo(() => designs.filter(item => (category === 'All' || item.category === category) &&
    (item.name + ' ' + item.category).toLowerCase().includes(query.trim().toLowerCase())), [designs, category, query]);
  const card = useMemo(() => {
    if (!design) return null;
    const values: Record<string, string> = {
      Hosts: title.trim() || 'Maya’s 30th Birthday', Occasion: occasion.trim() || 'Birthday celebration',
      Date: date ? date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : 'June 20, 2027',
      Time: date ? date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '3:00 PM',
      Venue: location.trim() || 'The Garden House, Manila', Address: location.trim() ? '' : '12 Garden Street, Manila', Note: '',
    };
    return { ...design.card, layers: (design.layers ?? design.card.layers ?? []).map(layer =>
      layer.name in values ? { ...layer, text: values[layer.name], visible: Boolean(values[layer.name]) } : layer) };
  }, [design, title, occasion, date, location]);
  const choose = (slug: string) => { setSelected(slug); setBrowse(false); };
  const openPicker = () => { setPickerDate(date ?? new Date()); setPicker(Platform.OS === 'ios' ? 'ios' : 'date'); };
  const submit = () => {
    if (busy || !connected || !design) return;
    onCreate({ design: selected, quickSetup: true, title: title.trim(), occasion: occasion.trim(),
      location: location.trim(), startsAt: date?.toISOString() ?? '', timeZone: zone, visibility: 'private',
      ...(aiDetails ? { description: aiDetails.description, dressCode: aiDetails.dressCode,
        guestInfo: { giftNote: aiDetails.giftNote } } : {}) });
  };
  function applySuggestion(suggestion: EventSuggestion) {
    setTitle(suggestion.title); setOccasion(suggestion.occasion); setLocation(suggestion.location);
    if (suggestion.startsAtLocal) {
      const proposed = new Date(suggestion.startsAtLocal);
      if (Number.isFinite(proposed.getTime())) setDate(proposed);
    }
    if (designs.some(item => item.slug === suggestion.design)) setSelected(suggestion.design);
    setAiDetails(suggestion);
  }
  return <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.eyebrow}>Invitation studio</Text>
      <Text accessibilityRole="header" style={s.heading}>Quick setup</Text>
      <Text style={s.description}>Add what you know. Your private draft can be edited later.</Text>
      <EventAssist timeZone={zone} onApply={applySuggestion} />
      <View style={s.panel}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: preview }} onPress={() => setPreview(value => !value)} style={s.row}>
          <Text style={s.label}>Live preview</Text><Text style={s.link}>{preview ? 'Hide' : 'Show'}</Text>
        </Pressable>
        {preview && card && <View style={s.stage}><CardArtwork card={card} width={Math.min(200, width - 90)} designSlug={selected} /></View>}
        {preview && !card && !catalogError && <Text style={s.description}>Loading designs…</Text>}
        <Text style={s.hint}>Example details appear until you enter your own.</Text>
        <Pressable accessibilityRole="button" onPress={() => setBrowse(true)} style={s.row}>
          <Text style={s.label}>{design?.name ?? 'Card design'}</Text><Text style={s.link}>Change design</Text>
        </Pressable>
      </View>
      {!!catalogError && <><InlineFeedback tone="error">{catalogError}</InlineFeedback>
          <Pressable accessibilityRole="button" onPress={() => { setCatalogError(''); setAttempt(n => n + 1); }} style={s.secondary}><Text style={s.link}>Retry designs</Text></Pressable></>}
      <View style={s.field}><Text style={s.label}>Event title</Text>
        <TextInput accessibilityLabel="Event title" value={title} onChangeText={setTitle} maxLength={100} placeholder="e.g. Maya’s 30th Birthday" placeholderTextColor={theme.colors.muted} style={s.input} /></View>
      <View style={s.field}><Text style={s.label}>Occasion</Text>
        <TextInput accessibilityLabel="Occasion" value={occasion} onChangeText={setOccasion} maxLength={100} placeholder="e.g. Birthday celebration" placeholderTextColor={theme.colors.muted} style={s.input} /></View>
      <View style={s.field}><Text style={s.label}>Date and time</Text><Text style={s.hint}>{zone.replace(/_/g, ' ')}</Text>
        <Pressable accessibilityRole="button" onPress={openPicker} style={s.input}><Text style={date ? s.value : s.hint}>
          {date ? date.toLocaleString() : 'Choose date and time · Optional'}</Text></Pressable>
        {date && <Pressable accessibilityRole="button" onPress={() => setDate(null)}><Text style={s.link}>Clear date</Text></Pressable>}</View>
      <View style={s.field}><Text style={s.label}>Location</Text>
        <TextInput accessibilityLabel="Location" value={location} onChangeText={setLocation} maxLength={160} placeholder="e.g. The Garden House, Manila" placeholderTextColor={theme.colors.muted} style={s.input} /></View>
      <Text style={s.hint}>Invitations stay private. Create an account later to keep this draft in your workspace.</Text>
      {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
      {!connected && !busy && !!error && <Pressable accessibilityRole="button" onPress={onRetryConnection} style={s.secondary}><Text style={s.link}>Reconnect</Text></Pressable>}
      <Pressable accessibilityRole="button" disabled={busy || !connected || !design} onPress={submit}
        style={[s.primary, (busy || !connected || !design) && s.disabled]}>
        <Text style={s.primaryText}>{busy ? 'Creating draft…' : 'Create draft'}</Text>
      </Pressable>
    </ScrollView>
    <Modal visible={browse} animationType={reduced ? 'none' : 'slide'} onRequestClose={() => setBrowse(false)} presentationStyle="pageSheet">
      <View style={s.modal}>
        <View style={s.row}><Text accessibilityRole="header" style={s.heading}>Card designs</Text>
          <Pressable accessibilityRole="button" onPress={() => setBrowse(false)} style={s.secondary}><Text style={s.link}>Done</Text></Pressable></View>
        <TextInput accessibilityLabel="Search designs" value={query} onChangeText={setQuery} placeholder="Search designs" placeholderTextColor={theme.colors.muted} style={s.input} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
          {categories.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: category === item }}
            onPress={() => setCategory(item)} style={[s.chip, category === item && s.activeChip]}>
            <Text style={category === item ? s.primaryText : s.value}>{item}</Text></Pressable>)}
        </ScrollView>
        <FlatList data={filtered} numColumns={2} keyExtractor={item => item.slug} keyboardShouldPersistTaps="handled"
          columnWrapperStyle={s.columns} contentContainerStyle={s.grid}
          ListEmptyComponent={<Text style={s.description}>No matching designs.</Text>}
          renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: selected === item.slug }}
            onPress={() => choose(item.slug)} style={[s.tile, selected === item.slug && s.selectedTile]}>
            <CardArtwork card={{ ...item.card, layers: item.layers ?? item.card.layers }} width={Math.min(125, (width - 80) / 2)} designSlug={item.slug} />
            <Text style={s.label}>{item.name}</Text><Text style={s.hint}>{item.category}</Text>
          </Pressable>} />
      </View>
    </Modal>
    {picker === 'ios' ? <Modal transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={() => setPicker(null)}>
      <View style={s.overlay}><View style={s.dialog}>
        <Text accessibilityRole="header" style={s.label}>Choose date and time</Text>
        <DateTimePicker value={pickerDate} mode="datetime" display="spinner" onChange={(_, value) => { if (value) setPickerDate(value); }} />
        <View style={s.row}><Pressable accessibilityRole="button" onPress={() => setPicker(null)} style={s.secondary}><Text style={s.link}>Cancel</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => { setDate(pickerDate); setPicker(null); }} style={s.secondary}><Text style={s.link}>Done</Text></Pressable></View>
      </View></View>
    </Modal> : picker === 'date' || picker === 'time' ? <DateTimePicker value={pickerDate} mode={picker}
      onChange={(event, value) => {
        if (event.type === 'dismissed' || !value) { setPicker(null); return; }
        if (picker === 'date') { setPickerDate(value); setPicker('time'); }
        else { setDate(value); setPicker(null); }
      }} /> : null}
  </KeyboardAvoidingView>;
}

const c = theme.colors;
const s = StyleSheet.create({
  flex: { flex: 1 }, content: { padding: 20, paddingBottom: 48, gap: 16 },
  eyebrow: { color: c.accentText, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  heading: { color: c.ink, fontSize: 30, fontWeight: '600' }, description: { color: c.muted, fontSize: 16, lineHeight: 23 },
  panel: { padding: 14, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { color: c.ink, fontSize: 16, fontWeight: '600' }, link: { color: c.accentText, fontSize: 15, fontWeight: '600' },
  hint: { color: c.muted, fontSize: 13, lineHeight: 19 }, value: { color: c.ink, fontSize: 16 },
  stage: { alignItems: 'center', padding: 12, backgroundColor: c.paperAlt, borderRadius: 12 },
  field: { gap: 6 }, input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 12, borderWidth: 1,
    borderColor: c.lineStrong, borderRadius: 12, backgroundColor: c.surface, color: c.ink, fontSize: 16, justifyContent: 'center' },
  primary: { minHeight: 50, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' }, disabled: { opacity: .55 },
  secondary: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  modal: { flex: 1, padding: 20, gap: 12, backgroundColor: c.paper }, chips: { gap: 8 },
  chip: { paddingHorizontal: 15, minHeight: 40, justifyContent: 'center', borderWidth: 1, borderColor: c.lineStrong, borderRadius: 22 },
  activeChip: { backgroundColor: c.ink, borderColor: c.ink }, columns: { gap: 10 }, grid: { gap: 10, paddingBottom: 30 },
  tile: { flex: 1, padding: 10, alignItems: 'center', gap: 5, borderWidth: 1, borderColor: c.line, borderRadius: 12, backgroundColor: c.surface },
  selectedTile: { borderColor: c.accentText, borderWidth: 2 },
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#0006' },
  dialog: { padding: 16, borderRadius: 16, backgroundColor: c.surface, gap: 8 },
});
