import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import type { EventSuggestion } from '../../lib/ai-event';
import { api } from './api';
import InlineFeedback from './InlineFeedback';
import WorkspaceIcon from './WorkspaceIcon';
import { MotionReveal } from './WorkspaceMotion';
import { workspaceTheme as theme } from './workspace-theme';

const mainFields: [keyof EventSuggestion, string, number][] = [
  ['title', 'Event title', 100], ['occasion', 'Occasion', 100], ['description', 'Invitation wording', 1000],
];
const extraFields: [keyof EventSuggestion, string, number][] = [
  ['location', 'Location', 160], ['startsAtLocal', 'Date and time', 16],
  ['dressCode', 'Dress code', 160], ['giftNote', 'Gift note', 500],
];
const starters = [
  ['Birthday', 'A relaxed birthday dinner with friends in a garden'],
  ['Wedding', 'An intimate wedding celebration with a classic feel'],
  ['Baby shower', 'A cheerful baby shower with family and friends'],
] as const;

/** Shared by signed-in and guest setup. Suggestions remain editable until applied. */
export default function EventAssist({ token, timeZone, onApply }: {
  token?: string; timeZone: string; onApply: (value: EventSuggestion) => void;
}) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [suggestion, setSuggestion] = useState<EventSuggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [useDesign, setUseDesign] = useState(true);
  const [consent, setConsent] = useState(false);

  async function generate() {
    if (busy || !consent || prompt.trim().length < 8) return;
    setBusy(true); setError('');
    Keyboard.dismiss();
    try {
      const result = await api.eventSuggestion(token, prompt.trim(), timeZone);
      setSuggestion(result.suggestion); setApplied(false); setExtrasOpen(false); setUseDesign(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'AI Assist is unavailable. Try again.');
    } finally { setBusy(false); }
  }
  function edit(key: keyof EventSuggestion, value: string) {
    setSuggestion(current => current ? { ...current, [key]: value } : current);
    setApplied(false);
  }
  function field([key, label, limit]: [keyof EventSuggestion, string, number]) {
    const multiline = key === 'description' || key === 'giftNote';
    return <View key={key} style={s.field}>
      <Text style={s.label}>{label}</Text>
      {key === 'startsAtLocal' && <Text style={s.meta}>YYYY-MM-DDTHH:mm · {timeZone.replace(/_/g, ' ')}</Text>}
      <TextInput accessibilityLabel={label} style={[s.input, multiline && s.multiline]}
        value={suggestion?.[key] ?? ''} maxLength={limit} multiline={multiline}
        autoCapitalize={key === 'startsAtLocal' ? 'none' : 'sentences'}
        onChangeText={value => edit(key, value)} />
    </View>;
  }
  return <View style={s.panel}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={s.trigger}
      onPress={() => setOpen(value => !value)}>
      <View style={s.icon}><WorkspaceIcon name={applied ? 'check' : 'sparkles'} color={theme.colors.accentText} size={22} /></View>
      <View style={s.triggerCopy}>
        <Text style={s.title}>{applied ? 'AI draft applied' : 'Draft with AI'}</Text>
        <Text style={s.meta}>{applied ? 'Review or revise your suggestions' : 'Turn a short brief into editable details'}</Text>
      </View>
      <WorkspaceIcon name={open ? 'up' : 'down'} color={theme.colors.accentText} size={19} />
    </Pressable>
    {open && <MotionReveal style={s.body}>
      <View style={s.field}>
        <Text style={s.label}>Describe your event</Text>
        <TextInput accessibilityLabel="Describe your event" style={[s.input, s.multiline]}
          value={prompt} onChangeText={setPrompt} maxLength={1500} multiline editable={!busy}
          placeholder="What are you celebrating? Include the mood and any details you know."
          placeholderTextColor={theme.colors.muted} />
      </View>
      {!prompt && <View style={s.starters}>
        {starters.map(([label, value]) => <Pressable key={label} accessibilityRole="button"
          style={s.chip} onPress={() => setPrompt(value)}><Text style={s.chipText}>{label}</Text></Pressable>)}
      </View>}
      <Text style={s.meta}>Your brief is sent to Google Gemini. Avoid sensitive information.</Text>
      <View style={s.designChoice}>
        <Text style={[s.meta, s.triggerCopy]}>I agree to send this brief and my time zone to Google Gemini.</Text>
        <Switch accessibilityLabel="Agree to send brief and time zone to Google Gemini" value={consent} onValueChange={setConsent} />
      </View>
      <Pressable accessibilityRole="button" disabled={busy || !consent || prompt.trim().length < 8}
        style={[s.primary, (busy || !consent || prompt.trim().length < 8) && s.disabled]} onPress={() => void generate()}>
        <Text style={s.primaryText}>{busy ? 'Preparing suggestions…' : suggestion ? 'Generate new suggestions' : 'Suggest details'}</Text>
      </Pressable>
      {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
      {suggestion && !busy && <View style={s.review}>
        <Text accessibilityRole="header" style={s.reviewTitle}>Review your draft</Text>
        <Text style={s.meta}>Edit the suggestions before replacing your setup details.</Text>
        {mainFields.map(field)}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: extrasOpen }}
          style={s.disclosure} onPress={() => setExtrasOpen(value => !value)}>
          <Text style={s.link}>More details</Text>
          <WorkspaceIcon name={extrasOpen ? 'up' : 'down'} color={theme.colors.accentText} size={18} />
        </Pressable>
        {extrasOpen && <MotionReveal style={s.fields}>{extraFields.map(field)}</MotionReveal>}
        {!!suggestion.design && <View style={s.designChoice}>
          <View style={s.triggerCopy}><Text style={s.label}>Use suggested design</Text>
            <Text style={s.meta}>{suggestion.design.replace(/-/g, ' ')}</Text></View>
          <Switch accessibilityLabel="Use suggested design" value={useDesign}
            onValueChange={value => { setUseDesign(value); setApplied(false); }} />
        </View>}
        <Pressable accessibilityRole="button" disabled={!suggestion.title.trim() || applied}
          style={[s.primary, (!suggestion.title.trim() || applied) && s.disabled]}
          onPress={() => { onApply({ ...suggestion, design: useDesign ? suggestion.design : '' });
            setApplied(true); setOpen(false); Keyboard.dismiss(); }}>
          <Text style={s.primaryText}>{applied ? 'Applied to setup' : 'Apply to setup'}</Text>
        </Pressable>
      </View>}
    </MotionReveal>}
  </View>;
}

const c = theme.colors;
const s = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: c.lineStrong, borderRadius: 16, backgroundColor: c.surface, overflow: 'hidden' },
  trigger: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: c.paperAlt, alignItems: 'center', justifyContent: 'center' },
  triggerCopy: { flex: 1, gap: 2 }, title: { color: c.ink, fontSize: 17, fontWeight: '600' },
  body: { padding: 16, paddingTop: 2, gap: 14 }, field: { gap: 6 }, fields: { gap: 12 },
  label: { color: c.ink, fontSize: 15, fontWeight: '600' },
  input: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 11, borderWidth: 1,
    borderColor: c.lineStrong, borderRadius: 12, color: c.ink, backgroundColor: c.surface, fontSize: 16 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  meta: { color: c.muted, fontSize: 13, lineHeight: 19 },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 42, paddingHorizontal: 14, borderWidth: 1, borderColor: c.line, borderRadius: 22,
    justifyContent: 'center', backgroundColor: c.paper },
  chipText: { color: c.accentText, fontSize: 14, fontWeight: '600' },
  primary: { minHeight: 48, borderRadius: 24, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' }, disabled: { opacity: .55 },
  review: { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16, gap: 12 },
  reviewTitle: { color: c.ink, fontSize: 20, fontWeight: '600' },
  disclosure: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  designChoice: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 },
  link: { color: c.accentText, fontSize: 16, fontWeight: '600' },
});
