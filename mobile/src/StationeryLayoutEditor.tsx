import InlineFeedback from './InlineFeedback';
import DirectionalChevron from './DirectionalChevron';
import { workspaceTheme } from './workspace-theme';
import { useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView,
  StyleSheet, Switch, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { CardArtwork } from './StationeryPreview';
import WebStationeryPreview from './WebStationeryPreview';
import StudioToolSheet from './StudioToolSheet';
import { useCompactCanvas } from './useCompactCanvas';
import type { MotifId } from './StationeryMotif';
import type { BackdropStyle, CardOptions, CardStyle, EditableLayer } from './designer-api';

export const fonts = [
  ['Bodoni Moda', '"Bodoni Moda", "Times New Roman", serif'],
  ['Cormorant Garamond', '"Cormorant Garamond", Georgia, serif'],
  ['Playfair Display', '"Playfair Display", Georgia, serif'],
  ['Libre Baskerville', '"Libre Baskerville", Georgia, serif'],
  ['Fraunces', '"Fraunces", Georgia, serif'],
  ['EB Garamond', '"EB Garamond", "Times New Roman", serif'],
  ['Lora', '"Lora", Georgia, serif'], ['Great Vibes', '"Great Vibes", cursive'],
  ['Caveat', '"Caveat", cursive'], ['Parisienne', '"Parisienne", cursive'],
  ['Allura', '"Allura", cursive'], ['Satisfy', '"Satisfy", cursive'],
  ['Jost', '"Jost", "Helvetica Neue", Arial, sans-serif'],
  ['DM Sans', '"DM Sans", "Helvetica Neue", Arial, sans-serif'],
  ['Inter', '"Inter", system-ui, sans-serif'], ['Space Mono', '"Space Mono", ui-monospace, monospace'],
];
const c = workspaceTheme.colors;

const patterns = ['plain', 'paper', 'linen', 'gradient', 'confetti', 'sunburst', 'botanical', 'stars', 'marble', 'gingham', 'arches', 'ribbons'];
const motifs: MotifId[] = ['arch', 'trellis', 'deco', 'rule', 'terrazzo', 'bloom', 'frame', 'sun', 'balloons', 'bunting', 'candles', 'stars', 'rings', 'mobile', 'fir', 'tree', 'forest', 'fireworks', 'tassel', 'coupe', 'branch', 'wheat', 'key', 'dove', 'hearts'];
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, Math.round(n * 10) / 10));
const hex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

function normalize(card: CardStyle): EditableLayer[] {
  return (card.layers || []).map((l, i) => ({
    id: l.id || 'layer_' + i, name: l.name || 'Text ' + (i + 1), text: l.text || '',
    font: l.font || fonts[12][1], size: l.size ?? 4, color: l.color || card.ink,
    weight: l.weight ?? 400, italic: l.italic ?? false, uppercase: l.uppercase ?? false,
    tracking: l.tracking ?? 0, lineHeight: l.lineHeight ?? 1.35, align: l.align || 'center',
    x: l.x ?? 10, y: l.y ?? 20, width: l.width ?? 80, visible: l.visible ?? true,
  }));
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }}
    onPress={onPress} style={[s.chip, active && s.active]}>
    <Text style={[s.chipText, active && s.activeText]}>{label}</Text>
  </Pressable>;
}
function Label({ children }: { children: string }) { return <Text style={s.label}>{children}</Text>; }
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  function commit() {
    if (hex(draft.trim())) { onChange(draft.trim()); setInvalid(false); }
    else setInvalid(true);
  }
  return <View style={s.field}>
    <Label>{label}</Label>
    <View style={s.row}>
      <View style={[s.swatch, { backgroundColor: value }]} />
      <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel={label + ' hex color'} value={draft} onChangeText={next => {
        setDraft(next); setInvalid(false);
        if (hex(next.trim())) onChange(next.trim());
      }}
        onEndEditing={commit} onSubmitEditing={commit} autoCapitalize="characters" maxLength={7}
        style={[s.input, s.hexInput]} />
    </View>
    {invalid ? <InlineFeedback tone="error">Enter a color such as #B08D57.</InlineFeedback> : null}
  </View>;
}
function Stepper({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (n: number) => void;
}) {
  return <View style={s.stepper}>
    <Text style={s.label}>{label}</Text>
    <View style={s.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Decrease ' + label} style={s.step}
        onPress={() => onChange(clamp(value - step, min, max))}><Text style={s.stepText}>−</Text></Pressable>
      <Text style={s.value}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={'Increase ' + label} style={s.step}
        onPress={() => onChange(clamp(value + step, min, max))}><Text style={s.stepText}>+</Text></Pressable>
    </View>
  </View>;
}

function DragHandle({ layer, width, onMove }: { layer: EditableLayer; width: number; onMove: (x: number, y: number) => void }) {
  const height = width * 1.4;
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => { setOffset({ x: g.dx, y: g.dy }); },
    onPanResponderRelease: (_, g) => {
      onMove(clamp(layer.x + g.dx / width * 100, -30, 100), clamp(layer.y + g.dy / height * 100, -5, 99));
      setOffset({ x: 0, y: 0 });
    },
    onPanResponderTerminate: () => { setOffset({ x: 0, y: 0 }); },
  }), [layer.x, layer.y, width, height, onMove]);
  if (!layer.visible) return null;
  return <View accessibilityLabel={'Move ' + layer.name + '. Use position controls for precise placement.'}
    {...responder.panHandlers} style={[s.handle, {
      left: width * layer.x / 100 + offset.x, top: height * layer.y / 100 + offset.y,
      width: width * layer.width / 100, height: Math.max(20, width * layer.size / 100 * layer.lineHeight * 1.5),
    }]} />;
}

type LayoutTab = 'Text' | 'Paper' | 'Backdrop';

export default function StationeryLayoutEditor({ visible, card, backdrop, designSlug, hasBackdropImage, reduced, initialLayerId, initialTab = 'Text', onClose, onDone }: {
  visible: boolean; card: CardStyle; backdrop: BackdropStyle; designSlug?: string; hasBackdropImage?: boolean; reduced: boolean;
  initialLayerId?: string; initialTab?: LayoutTab;
  onClose: () => void; onDone: (card: CardOptions, backdrop: Partial<BackdropStyle> & { removeImage?: boolean }) => void;
}) {
  const { width, height } = useWindowDimensions();
  const canvas = useCompactCanvas();
  const [advanced, setAdvanced] = useState(false);
  const [showFonts, setShowFonts] = useState(false);
  const [draft, setDraft] = useState<CardOptions>({});
  const [layers, setLayers] = useState<EditableLayer[]>(() => normalize(card));
  const [selected, setSelected] = useState(layers.find(layer => layer.id === initialLayerId)?.id || layers[0]?.id || '');
  const [paper, setPaper] = useState(backdrop);
  const [removeImage, setRemoveImage] = useState(false);
  const [tab, setTab] = useState<LayoutTab>(initialTab);
  const [changed, setChanged] = useState(false);
  const canvasWidth = Math.max(80, Math.min(width - 48, height * .20 / 1.4, 180));
  const layer = layers.find(l => l.id === selected);
  const shown = { ...card, ...draft, layers };
  function updateLayer(patch: Partial<EditableLayer>) {
    setLayers(previous => previous.map(l => l.id === selected ? { ...l, ...patch } : l)); setChanged(true);
  }
  function updateCard(patch: CardOptions) { setDraft(previous => ({ ...previous, ...patch })); setChanged(true); }
  function updateBackdrop(patch: Partial<BackdropStyle>) { setPaper(previous => ({ ...previous, ...patch })); setChanged(true); }
  function addLayer() {
    if (layers.length >= 40) return;
    const id = 'layer_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const next: EditableLayer = { id, name: 'Text ' + (layers.length + 1), text: 'New text',
      font: fonts[12][1], size: 4, color: shown.ink, weight: 400, italic: false, uppercase: false,
      tracking: 0, lineHeight: 1.35, align: 'center', x: 10, y: 40, width: 80, visible: true };
    setLayers(previous => [...previous, next]); setSelected(id); setChanged(true);
  }
  function deleteLayer() {
    Alert.alert('Remove text layer?', 'This removes the selected text from the card.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => {
        const next = layers.filter(l => l.id !== selected); setLayers(next); setSelected(next[0]?.id || ''); setChanged(true);
      } },
    ]);
  }
  function close() {
    if (!changed) { onClose(); return; }
    Alert.alert('Discard layout edits?', 'Your previous design will be kept.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  }
  function done() {
    if (!changed) { onClose(); return; }
    const cardChanged = Object.keys(draft).length > 0 || JSON.stringify(layers) !== JSON.stringify(normalize(card));
    const paperChanges: Partial<BackdropStyle> & { removeImage?: boolean } = {};
    if (paper.pattern !== backdrop.pattern) paperChanges.pattern = paper.pattern;
    if (paper.color1 !== backdrop.color1) paperChanges.color1 = paper.color1;
    if (paper.color2 !== backdrop.color2) paperChanges.color2 = paper.color2;
    if (removeImage) paperChanges.removeImage = true;
    onDone(cardChanged ? { background: shown.background, ink: shown.ink, accent: shown.accent, border: shown.border,
      borderColor: shown.borderColor, motif: shown.motif, layers } : {}, paperChanges);
  }
  return <StudioToolSheet visible={visible} reduced={reduced} onClose={close}>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" onPress={close} style={s.action}><Text style={s.link}>Cancel</Text></Pressable>
        <Text accessibilityRole="header" style={s.title}>Card layout</Text>
        <Pressable accessibilityRole="button" onPress={done} style={s.action}><Text style={s.link}>Done</Text></Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: canvas.expanded }} onPress={canvas.toggle} style={s.canvasToggle}>
        <Text style={s.link}>{canvas.expanded ? 'Hide card preview' : 'Show card preview'}</Text>
      </Pressable>
      {canvas.showCanvas ? <View style={s.canvas}>
        <View style={{ width: canvasWidth, height: canvasWidth * 1.4, overflow: 'hidden' }}>
          <WebStationeryPreview mode="card" card={shown} backdrop={{ ...paper, imageSource: removeImage ? undefined : paper.imageSource }} designSlug={designSlug} reduced={reduced}
            width={canvasWidth} height={canvasWidth * 1.4} onSelectLayer={id => {
              if (layers.some(l => l.id === id)) { setSelected(id); setTab('Text'); }
            }} fallback={<CardArtwork card={shown} width={canvasWidth} designSlug={designSlug} />} />
          {layer && tab === 'Text' ? <DragHandle layer={layer} width={canvasWidth}
            onMove={(x, y) => updateLayer({ x, y })} /> : null}
        </View>
      </View> : null}
      <View style={s.tabs}>
        {(['Text', 'Paper', 'Backdrop'] as const).map(item => <Chip key={item} label={item === 'Paper' ? 'Colours' : item}
          active={tab === item} onPress={() => setTab(item)} />)}
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {tab === 'Text' ? <>
          <Text style={s.hint}>Tap text on the card or choose a layer below. Drag the outlined layer to move it, or use the position controls.</Text>
          <View style={s.wrap}>{layers.map(l => <Chip key={l.id} label={l.name} active={selected === l.id}
            onPress={() => setSelected(l.id)} />)}
            {layers.length < 40 ? <Chip label="+ Add text" onPress={addLayer} /> : null}
          </View>
          {layer ? <>
            <Text style={s.label}>Text</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Layer text" style={[s.input, s.multiline]} multiline maxLength={1000}
              value={layer.text} onChangeText={text => updateLayer({ text })} />
            <View style={s.stepper}><Text style={s.label}>Visible</Text>
              <Switch accessibilityLabel="Layer visible" value={layer.visible} onValueChange={visible => updateLayer({ visible })} />
            </View>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showFonts }} onPress={() => setShowFonts(v => !v)} style={s.disclosure}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Text style={s.link}>Typeface · {fonts.find(([, font]) => font === layer.font)?.[0] || 'Custom'}</Text>
                <DirectionalChevron direction={showFonts ? 'up' : 'down'} color={workspaceTheme.colors.accentText} />
              </View>
            </Pressable>
            {showFonts ? <View style={s.wrap}>{fonts.map(([name, font]) => <Chip key={font} label={name}
              active={layer.font === font} onPress={() => { updateLayer({ font }); setShowFonts(false); }} />)}</View> : null}
            <ColorField key={layer.id} label="Text color" value={layer.color}
              onChange={color => updateLayer({ color })} />
            <View style={s.wrap}>
              {(['left', 'center', 'right'] as const).map(align => <Chip key={align} label={align}
                active={layer.align === align} onPress={() => updateLayer({ align })} />)}
              <Chip label="Italic" active={layer.italic} onPress={() => updateLayer({ italic: !layer.italic })} />
              <Chip label="Uppercase" active={layer.uppercase} onPress={() => updateLayer({ uppercase: !layer.uppercase })} />
            </View>
            <Stepper label="Size" value={layer.size} min={.5} max={30} step={.5} onChange={size => updateLayer({ size })} />
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: advanced }} onPress={() => setAdvanced(v => !v)} style={s.disclosure}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={s.link}>Position and typography</Text>
                <DirectionalChevron direction={advanced ? 'up' : 'down'} color={workspaceTheme.colors.accentText} /></View>
            </Pressable>
            {advanced ? <>
            <Stepper label="Weight" value={layer.weight} min={100} max={900} step={100} onChange={weight => updateLayer({ weight })} />
            <Stepper label="Width %" value={layer.width} min={5} max={130} step={2} onChange={width => updateLayer({ width })} />
            <Stepper label="Horizontal %" value={layer.x} min={-30} max={100} step={1} onChange={x => updateLayer({ x })} />
            <Stepper label="Vertical %" value={layer.y} min={-5} max={99} step={1} onChange={y => updateLayer({ y })} />
            <Stepper label="Letter spacing" value={layer.tracking} min={-.2} max={1} step={.1} onChange={tracking => updateLayer({ tracking })} />
            <Stepper label="Line height" value={layer.lineHeight} min={.8} max={3} step={.1} onChange={lineHeight => updateLayer({ lineHeight })} />
            </> : null}
            <Pressable accessibilityRole="button" onPress={deleteLayer} style={s.action}><Text style={s.error}>Remove text layer</Text></Pressable>
          </> : <Text style={s.hint}>Add a text layer to begin.</Text>}
        </> : tab === 'Paper' ? <>
          <ColorField label="Paper color" value={shown.background} onChange={background => updateCard({ background })} />
          <ColorField label="Ink" value={shown.ink} onChange={ink => updateCard({ ink })} />
          <ColorField label="Accent" value={shown.accent} onChange={accent => updateCard({ accent })} />
          <Label>Border</Label>
          <View style={s.wrap}>{(['none', 'rule', 'double', 'frame'] as const).map(border =>
            <Chip key={border} label={border} active={shown.border === border} onPress={() => updateCard({ border })} />)}</View>
          <ColorField label="Border color" value={shown.borderColor} onChange={borderColor => updateCard({ borderColor })} />
          <Label>Artwork</Label>
          <View style={s.wrap}><Chip label="None" active={!shown.motif} onPress={() => updateCard({ motif: null })} />
            {motifs.map(m => <Chip key={m} label={m} active={shown.motif === m} onPress={() => updateCard({ motif: m })} />)}
          </View>
        </> : <>
          {hasBackdropImage ? <View style={s.stepper}><Text style={s.label}>Replace uploaded backdrop</Text>
            <Switch accessibilityLabel="Replace uploaded backdrop" value={removeImage} onValueChange={value => {
              if (value) Alert.alert('Replace uploaded backdrop?', 'The invitation will use the selected pattern. The original file is not deleted.', [
                { text: 'Cancel', style: 'cancel' }, { text: 'Replace', style: 'destructive', onPress: () => { setRemoveImage(true); setChanged(true); } },
              ]);
              else { setRemoveImage(false); setChanged(true); }
            }} /></View> : null}
          {!hasBackdropImage || removeImage ? <>
          <Label>Pattern</Label>
          <View style={s.wrap}>{patterns.map(pattern => <Chip key={pattern} label={pattern}
            active={paper.pattern === pattern} onPress={() => updateBackdrop({ pattern })} />)}</View>
          <ColorField label="First color" value={paper.color1} onChange={color1 => updateBackdrop({ color1 })} />
          <ColorField label="Second color" value={paper.color2} onChange={color2 => updateBackdrop({ color2 })} />
          </> : null}
          {hasBackdropImage && !removeImage ? <Text style={s.hint}>Your uploaded image remains in use until you choose to replace it.</Text> : null}
        </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </StudioToolSheet>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.paper }, flex: { flex: 1 },
  canvasToggle: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  disclosure: { minHeight: 48, justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  title: { fontSize: 23, color: c.ink, fontFamily: workspaceTheme.fonts.display },
  action: { minHeight: 48, justifyContent: 'center' }, link: { fontFamily: workspaceTheme.fonts.ui, color: c.accentText, fontSize: 16, fontWeight: '600' },
  canvas: { alignItems: 'center', backgroundColor: c.paperAlt, paddingVertical: 12 },
  handle: { position: 'absolute', borderWidth: 1.5, borderColor: c.accentText, backgroundColor: 'rgba(176,141,87,.08)' },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 8, padding: 9 },
  content: { padding: 20, paddingBottom: 50, gap: 12 }, field: { gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { minHeight: 48, paddingHorizontal: 13, borderRadius: 24, borderWidth: 1, borderColor: c.lineStrong, justifyContent: 'center' },
  active: { backgroundColor: c.ink, borderColor: c.ink },
  chipText: { fontFamily: workspaceTheme.fonts.ui, fontSize: 14, color: c.muted, textTransform: 'capitalize' }, activeText: { color: c.surface },
  label: { fontFamily: workspaceTheme.fonts.ui, color: c.ink, fontWeight: '600', fontSize: 15 }, hint: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 14, lineHeight: 20 },
  input: { fontFamily: workspaceTheme.fonts.ui, minHeight: 48, paddingHorizontal: 12, color: c.ink, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 12, backgroundColor: c.surface },
  multiline: { minHeight: 72, paddingVertical: 10, textAlignVertical: 'top' }, hexInput: { flex: 1 },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#b6a58f' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  step: { width: 48, height: 48, borderRadius: 22, borderWidth: 1, borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: c.accentText, fontSize: 21 }, value: { minWidth: 38, color: c.ink, textAlign: 'center', fontVariant: ['tabular-nums'] },
  error: { fontFamily: workspaceTheme.fonts.ui, color: c.danger, fontSize: 15 },
});
