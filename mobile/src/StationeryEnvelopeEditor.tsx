import { workspaceTheme } from './workspace-theme';
import DirectionalChevron from './DirectionalChevron';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Chip, ColorField, fonts } from './StationeryLayoutEditor';
import { EnvelopeArtwork } from './StationeryPreview';
import WebStationeryPreview from './WebStationeryPreview';
import StudioToolSheet from './StudioToolSheet';
import { useCompactCanvas } from './useCompactCanvas';
import type { EnvelopeOptions, EnvelopeStyle, SealStyle } from './designer-api';

const c = workspaceTheme.colors;

const seals: SealStyle[] = ['none', 'monogram', 'rosette', 'floral', 'crest', 'heart', 'star'];
const textures = ['smooth', 'laid', 'grain', 'cotton', 'linen', 'hammered', 'speckled', 'vellum'];
const liners = ['none', 'solid', 'stripe', 'dots', 'scallop', 'bloom', 'herringbone', 'gingham', 'stars', 'vine', 'waves', 'marble'];
const stamps = ['none', 'arch', 'bloom', 'deco', 'field', 'initial', 'balloon', 'candle', 'star'];
const motions = ['classic', 'quick', 'slow', 'wide', 'gatefold', 'band', 'pop', 'folio', 'slide', 'untie'];
const templateMotions: Record<string, string> = {
  'bunny-post': 'bunny-unfurl', 'picnic-pocket': 'picnic-unpack', 'party-pop-carton': 'party-pop',
  'little-sprout-packet': 'seed-sprout', 'star-mail': 'starburst-fold', 'heirloom-folio': 'heirloom-turn',
  'silk-veil': 'veil-slip', 'grand-affair': 'grand-open', 'secret-garden': 'garden-doors',
  'postmark-letter': 'letter-unfold', 'sculpture-lock': 'sculpture-release', 'celestial-aperture': 'celestial-turn',
  'wonderland-theatre': 'theatre-rise', 'origami-star': 'origami-unfold', 'epoque-lace': 'lace-unveil',
  'botanical-romance': 'botanical-unfold', 'citrus-postcard-picnic': 'picnic-unpack',
  'opera-gatefold': 'gatefold', 'vellum-belly-band': 'band', 'halloween-window': 'classic',
  'lunar-red-packet': 'slide', 'diwali-lantern': 'grand-open', 'eid-accordion': 'gatefold',
  'diploma-scroll': 'untie', 'spring-petal-fold': 'botanical-unfold', 'satin-ribbon-keepsake': 'untie',
  'botanical-banquet': 'garden-doors', 'moonrise-correspondence': 'letter-unfold',
};
const label = (value: string) => value.replace(/-/g, ' ').replace(/^./, ch => ch.toUpperCase());

type EnvelopeTab = 'Paper' | 'Details' | 'Opening';

export default function StationeryEnvelopeEditor({ envelope, host, designSlug, reduced, initialTab = 'Paper', onClose, onDone }: {
  envelope: EnvelopeStyle; host: string; reduced: boolean; onClose: () => void; onDone: (options: EnvelopeOptions) => void;
  initialTab?: EnvelopeTab; designSlug?: string;
}) {
  const { width, height } = useWindowDimensions();
  const canvas = useCompactCanvas();
  const [showFonts, setShowFonts] = useState(false);
  const [draft, setDraft] = useState(envelope);
  const [tab, setTab] = useState<EnvelopeTab>(initialTab);
  const [changed, setChanged] = useState(false);
  const update = (patch: Partial<EnvelopeStyle>) => { setDraft(prev => ({ ...prev, ...patch })); setChanged(true); };
  function close() {
    if (!changed) { onClose(); return; }
    Alert.alert('Discard envelope edits?', 'Your previous envelope settings will stay in place.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  }
  function done() {
    const keys = ['enabled', 'showSealInitial', 'color', 'flap', 'texture', 'sealColor', 'linerPattern', 'linerColor',
      'linerColor2', 'stamp', 'stampColor', 'font', 'openAnimation', 'returnAddress'] as const;
    const patch = Object.fromEntries(keys.filter(key => draft[key] !== envelope[key]).map(key => [key, draft[key]])) as EnvelopeOptions;
    if (draft.seal !== envelope.seal) patch.seal = draft.seal as SealStyle;
    onDone(patch);
  }
  const hasTemplate = Boolean(draft.templateId);
  const immersive = draft.templateId?.startsWith('immersive-') === true;
  const previewWidth = Math.max(100, Math.min(width - 48, height * .14 / (immersive ? 1.175 : .7), 220));
  const motionChoices = Array.from(new Set([...motions, ...(draft.openAnimation ? [draft.openAnimation] : []),
    ...(draft.templateId && templateMotions[draft.templateId] ? [templateMotions[draft.templateId]] : [])]));
  return <StudioToolSheet reduced={reduced} onClose={close}>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" style={s.action} onPress={close}><Text style={s.link}>Cancel</Text></Pressable>
        <Text accessibilityRole="header" style={s.title}>Envelope</Text>
        <Pressable accessibilityRole="button" style={s.action} onPress={done}><Text style={s.link}>Done</Text></Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: canvas.expanded }} onPress={canvas.toggle} style={s.canvasToggle}>
        <Text style={s.link}>{canvas.expanded ? 'Hide envelope preview' : 'Show envelope preview'}</Text>
      </Pressable>
      {canvas.showCanvas ? <View style={s.canvas}>
        <View style={s.switchRow}><Text style={s.label}>Use envelope</Text>
          <Switch accessibilityLabel="Use envelope" value={draft.enabled !== false} onValueChange={enabled => update({ enabled })} trackColor={{ true: c.accentText }} />
        </View>
        {draft.enabled !== false ? <WebStationeryPreview mode="envelope" envelope={draft} host={host} designSlug={designSlug} reduced={reduced}
          width={previewWidth} height={previewWidth * (immersive ? 1.175 : .7)}
          fallback={<EnvelopeArtwork envelope={draft} monogram={host} width={previewWidth} />} />
          : <Text style={s.hint}>The invitation will open directly to the card.</Text>}
      </View> : null}
      <View style={s.tabs}>{(['Paper', 'Details', 'Opening'] as const).map(item =>
        <Chip key={item} label={item} active={tab === item} onPress={() => setTab(item)} />)}</View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        {draft.enabled === false ? <Text style={s.hint}>Turn on the envelope to edit its settings.</Text>
          : immersive ? tab === 'Paper' ? <>
            <ColorField label="Primary material" value={draft.color} onChange={color => update({ color })} />
            <ColorField label="Lining" value={draft.linerColor} onChange={linerColor => update({ linerColor })} />
          </> : tab === 'Details' ? <>
            <ColorField label="Metal accent" value={draft.sealColor} onChange={sealColor => update({ sealColor })} />
            <View style={s.switchRow}><Text style={s.label}>Engrave initial</Text>
              <Switch accessibilityLabel="Engrave initial" value={draft.showSealInitial !== false}
                onValueChange={showSealInitial => update({ showSealInitial })} trackColor={{ true: c.accentText }} />
            </View>
            <Pressable accessibilityRole="button" onPress={() => setShowFonts(v => !v)} style={s.action}>
              <Text style={s.link}>Recipient typeface</Text>
            </Pressable>
            {showFonts ? <View style={s.wrap}>{fonts.map(([name, font]) => <Chip key={font} label={name} active={draft.font === font}
              onPress={() => { update({ font }); setShowFonts(false); }} />)}</View> : null}
          </> : <Text style={s.hint}>This design has its own opening mechanism. Use the invitation preview to play it.</Text>
          : tab === 'Paper' ? <>
            <ColorField label="Paper color" value={draft.color} onChange={color => update({ color })} />
            <Text style={s.label}>Paper texture</Text>
            <View style={s.wrap}>{textures.map(texture => <Chip key={texture} label={label(texture)} active={draft.texture === texture}
              onPress={() => update({ texture })} />)}</View>
            {!hasTemplate ? <>
              <Text style={s.label}>Flap</Text>
              <View style={s.wrap}>{['pointed', 'rounded', 'flat'].map(flap => <Chip key={flap} label={label(flap)} active={draft.flap === flap}
                onPress={() => update({ flap })} />)}</View>
            </> : <Text style={s.hint}>The selected template supplies its own folds.</Text>}
            <Text style={s.label}>Liner pattern</Text>
            <View style={s.wrap}>{liners.map(linerPattern => <Chip key={linerPattern} label={label(linerPattern)}
              active={draft.linerPattern === linerPattern} onPress={() => update({ linerPattern })} />)}</View>
            <ColorField label="Liner color" value={draft.linerColor} onChange={linerColor => update({ linerColor })} />
            <ColorField label="Liner accent" value={draft.linerColor2} onChange={linerColor2 => update({ linerColor2 })} />
          </> : tab === 'Details' ? <>
            {!hasTemplate ? <>
              <Text style={s.label}>Wax seal</Text>
              <View style={s.wrap}>{seals.map(seal => <Chip key={seal} label={label(seal)} active={draft.seal === seal}
                onPress={() => update({ seal })} />)}</View>
            </> : <Text style={s.hint}>This template has its own clasp design.</Text>}
            <ColorField label="Seal color" value={draft.sealColor} onChange={sealColor => update({ sealColor })} />
            <View style={s.switchRow}><Text style={s.label}>Show host initial</Text>
              <Switch accessibilityLabel="Show host initial" value={draft.showSealInitial !== false}
                onValueChange={showSealInitial => update({ showSealInitial })} trackColor={{ true: c.accentText }} />
            </View>
            <Text style={s.label}>Stamp</Text>
            <View style={s.wrap}>{stamps.map(stamp => <Chip key={stamp} label={label(stamp)} active={draft.stamp === stamp}
              onPress={() => update({ stamp })} />)}</View>
            <ColorField label="Stamp color" value={draft.stampColor} onChange={stampColor => update({ stampColor })} />
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showFonts }} onPress={() => setShowFonts(v => !v)} style={s.action}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={s.link}>Address typeface</Text>
                <DirectionalChevron direction={showFonts ? 'up' : 'down'} color={c.accentText} /></View>
            </Pressable>
            {showFonts ? <View style={s.wrap}>{fonts.map(([name, font]) => <Chip key={font} label={name} active={draft.font === font}
              onPress={() => { update({ font }); setShowFonts(false); }} />)}</View> : null}
            <Text style={s.label}>Return address</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Return address" style={s.input} value={draft.returnAddress || ''} maxLength={300}
              placeholder="Optional return address" onChangeText={returnAddress => update({ returnAddress })} />
          </> : <>
            <Text style={s.label}>Opening motion</Text>
            <Text style={s.hint}>The template determines its paper construction. Choose the opening pace or mechanism.</Text>
            <View style={s.wrap}>{motionChoices.map(openAnimation => <Chip key={openAnimation} label={label(openAnimation)}
              active={(draft.openAnimation || 'classic') === openAnimation} onPress={() => update({ openAnimation })} />)}</View>
          </>}
      </ScrollView>
    </KeyboardAvoidingView>
  </StudioToolSheet>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.paper }, flex: { flex: 1 },
  canvasToggle: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  action: { minHeight: 48, justifyContent: 'center' }, link: { fontFamily: workspaceTheme.fonts.ui, color: c.accentText, fontSize: 16, fontWeight: '600' },
  title: { fontSize: 23, color: c.ink, fontFamily: workspaceTheme.fonts.display },
  canvas: { alignItems: 'center', gap: 8, padding: 12, backgroundColor: c.paperAlt },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, alignSelf: 'stretch', gap: 10 },
  tabs: { flexDirection: 'row', justifyContent: 'center', gap: 8, padding: 9 },
  content: { padding: 20, paddingBottom: 50, gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  label: { fontFamily: workspaceTheme.fonts.ui, color: c.ink, fontWeight: '600', fontSize: 15 }, hint: { fontFamily: workspaceTheme.fonts.ui, color: c.muted, fontSize: 14, lineHeight: 20 },
  input: { fontFamily: workspaceTheme.fonts.ui, minHeight: 48, paddingHorizontal: 12, color: c.ink, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 12, backgroundColor: c.surface },
});
