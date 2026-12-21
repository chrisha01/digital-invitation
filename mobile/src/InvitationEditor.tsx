import InlineFeedback from './InlineFeedback';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { MotionReveal, DisclosureChevron } from './WorkspaceMotion';
import { workspaceTheme as theme } from './workspace-theme';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo, Alert, BackHandler, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError, type Invitation } from './api';
import { designerApi, type Design } from './designer-api';
import { CardArtwork } from './StationeryPreview';
import EventAssist from './EventAssist';
import type { EventSuggestion } from '../../lib/ai-event';

type Props = {
  invitation?: Invitation;
  design?: string;
  token: string;
  onCancel: () => void;
  onSaved: (invitation: Invitation) => void;
  onExpired: () => void;
};

function deviceZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function safeZone(value: string | undefined) {
  try {
    if (value) { new Intl.DateTimeFormat('en-GB', { timeZone: value }); return value; }
  } catch { /* Older or unsupported stored zone. */ }
  return 'UTC';
}

const commonZones = [
  'UTC', 'Asia/Manila', 'Asia/Singapore', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Hong_Kong',
  'Asia/Dubai', 'Asia/Kolkata', 'Australia/Sydney', 'Europe/London', 'Europe/Paris',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
];

function availableZones(current: string): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  let zones: string[] = [];
  try { zones = intl.supportedValuesOf?.('timeZone') ?? []; } catch { /* Use the common list. */ }
  return Array.from(new Set([current, ...commonZones, ...zones])).filter(Boolean);
}

function partsAt(date: Date, timeZone: string): number[] {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const part = (name: Intl.DateTimeFormatPartTypes) => Number(parts.find(p => p.type === name)?.value);
  return [part('year'), part('month'), part('day'), part('hour'), part('minute')];
}

function fieldsFor(value: string | null | undefined, zone: string) {
  if (!value || Number.isNaN(new Date(value).getTime())) return { date: '', time: '' };
  const [y, m, d, h, min] = partsAt(new Date(value), zone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { date: `${y}-${pad(m)}-${pad(d)}`, time: `${pad(h)}:${pad(min)}` };
}

function displayWallTime(date: string, time: string) {
  const value = new Date(date + 'T' + time + ':00Z');
  if (!Number.isFinite(value.getTime())) return date + ' · ' + time;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
  }).format(value);
}

/** Convert the entered wall time in the event's zone, rejecting invalid dates and DST gaps. */
function toInstant(date: string, time: string, zone: string): string | null {
  if (!date && !time) return null;
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const tm = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dm || !tm) throw new Error('Enter a date as YYYY-MM-DD and a time as HH:mm, or leave both blank.');
  const target = [+dm[1], +dm[2], +dm[3], +tm[1], +tm[2]];
  if (target[0] < 1000 || target[1] < 1 || target[1] > 12 || target[2] < 1 ||
      target[2] > 31 || target[3] > 23 || target[4] > 59) throw new Error('Enter a valid date and time.');
  const asUtc = ([y, m, d, h, min]: number[]) => Date.UTC(y, m - 1, d, h, min);
  const wanted = asUtc(target);
  let candidate = wanted;
  for (let i = 0; i < 4; i++) {
    const shown = partsAt(new Date(candidate), zone);
    const delta = wanted - asUtc(shown);
    if (!delta && shown.every((v, index) => v === target[index])) return new Date(candidate).toISOString();
    candidate += delta;
  }
  throw new Error('This date or time is invalid in the selected time zone.');
}

export default function InvitationEditor({ invitation, design, token, onCancel, onSaved, onExpired }: Props) {
  const zone = safeZone(invitation?.timeZone || deviceZone());
  const initial = fieldsFor(invitation?.startsAt, zone);
  const [title, setTitle] = useState(invitation?.title || '');
  const [host, setHost] = useState(invitation?.host || '');
  const [occasion, setOccasion] = useState(invitation?.occasion || '');
  const [location, setLocation] = useState(invitation?.location || '');
  const [address, setAddress] = useState(invitation?.address || '');
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [previewDesign, setPreviewDesign] = useState<Design | null>(null);
  const [aiDetails, setAiDetails] = useState<EventSuggestion | null>(null);
  const chosenDesign = aiDetails?.design || design;
  const [showPreview, setShowPreview] = useState(true);
  useEffect(() => {
    if (invitation) return;
    const controller = new AbortController();
    designerApi.catalog(token, controller.signal).then(({ designs }) => {
      setPreviewDesign(designs.find(item => item.slug === (chosenDesign || 'gilded-arch')) ?? designs[0] ?? null);
    }).catch(() => { /* Setup remains available if the catalog cannot load. */ });
    return () => controller.abort();
  }, [invitation, chosenDesign, token]);
  const previewCard = useMemo(() => {
    if (!previewDesign) return null;
    const wall = date && time ? new Date(`${date}T${time}:00Z`) : null;
    const valid = wall && Number.isFinite(wall.getTime()) ? wall : null;
    const values: Record<string, string> = {
      Hosts: title.trim() || 'Maya’s 30th Birthday', Occasion: occasion.trim() || 'Birthday celebration',
      Date: valid ? new Intl.DateTimeFormat(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(valid) : 'June 20, 2027',
      Time: valid ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(valid) : '3:00 PM',
      Venue: location.trim() || 'The Garden House, Manila',
      Address: address.trim() || (location.trim() ? '' : '12 Garden Street, Manila'), Note: '',
    };
    return { ...previewDesign.card, layers: previewDesign.layers?.map(layer => layer.name in values
      ? { ...layer, text: values[layer.name], visible: Boolean(values[layer.name]) } : layer) };
  }, [previewDesign, title, occasion, date, time, location, address]);
  const [timeZone, setTimeZone] = useState(zone);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [zoneOpen, setZoneOpen] = useState(false);
  const [zoneQuery, setZoneQuery] = useState('');
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; listener.remove(); };
  }, []);
  const zones = useMemo(() => availableZones(timeZone), [timeZone]);
  const filteredZones = useMemo(() => {
    const query = zoneQuery.trim().toLowerCase().replace(/ /g, '_');
    const matches = zones.filter(item => item.toLowerCase().includes(query));
    // Some runtimes do not expose supportedValuesOf. Accept any valid IANA
    // identifier typed into search, including aliases absent from the list.
    const raw = zoneQuery.trim().replace(/ /g, '_');
    if (raw && !matches.length) {
      try {
        const canonical = new Intl.DateTimeFormat('en-GB', { timeZone: raw }).resolvedOptions().timeZone;
        if (canonical) matches.push(canonical);
      } catch { /* Search has no matching time zone. */ }
    }
    return matches;
  }, [zones, zoneQuery]);
  const [picker, setPicker] = useState<'date' | 'time' | 'ios' | null>(null);
  const [pickerValue, setPickerValue] = useState(new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = useCallback(() => {
    if (busy) return;
    const changed = title !== (invitation?.title || '') || host !== (invitation?.host || '') ||
      occasion !== (invitation?.occasion || '') || location !== (invitation?.location || '') ||
      address !== (invitation?.address || '') || date !== initial.date || time !== initial.time || timeZone !== zone;
    if (!changed) { onCancel(); return; }
    Alert.alert('Discard changes?', 'Your unsaved changes will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onCancel },
    ]);
  }, [busy, title, host, occasion, location, address, date, time, timeZone, invitation, initial.date, initial.time, zone, onCancel]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { cancel(); return true; });
    return () => listener.remove();
  }, [cancel]);

  function openPicker() {
    setError(null);
    try {
      const selectedZone = timeZone.trim();
      new Intl.DateTimeFormat('en-GB', { timeZone: selectedZone });
      const value = toInstant(date, time, selectedZone);
      const initial = value ? new Date(value) : new Date(Date.now() + 60 * 60 * 1000);
      initial.setSeconds(0, 0);
      setPickerValue(initial);
      setPicker(Platform.OS === 'ios' ? 'ios' : 'date');
    } catch (problem) {
      setError(problem instanceof Error && problem.message.includes('date')
        ? problem.message : 'Choose a valid time zone before choosing a date.');
    }
  }

  function acceptPicker(value: Date) {
    const next = fieldsFor(value.toISOString(), timeZone.trim());
    setDate(next.date); setTime(next.time); setPicker(null);
  }

  async function save() {
    if (busy || !title.trim()) return;
    setError(null);
    try {
      const selectedZone = timeZone.trim();
      try { new Intl.DateTimeFormat('en-GB', { timeZone: selectedZone }); }
      catch { throw new Error('Enter a valid time zone, such as Asia/Manila.'); }
      const startsAt = invitation && date === initial.date && time === initial.time && selectedZone === zone
        ? invitation.startsAt : toInstant(date.trim(), time.trim(), selectedZone);
      setBusy(true);
      const input = { title: title.trim(), host: host.trim(), occasion: occasion.trim(),
        location: location.trim(), address: address.trim(), startsAt, timeZone: selectedZone };
      const changes = invitation ? {
        ...(input.title !== invitation.title ? { title: input.title } : {}),
        ...(input.host !== (invitation.host || '') ? { host: input.host } : {}),
        ...(input.occasion !== (invitation.occasion || '') ? { occasion: input.occasion } : {}),
        ...(input.location !== (invitation.location || '') ? { location: input.location } : {}),
        ...(input.address !== (invitation.address || '') ? { address: input.address } : {}),
        ...(startsAt !== invitation.startsAt ? { startsAt } : {}),
        ...(selectedZone !== zone ? { timeZone: selectedZone } : {}),
      } : input;
      const result = invitation
        ? await api.updateInvitation(invitation.id, changes, token)
        : await api.createInvitation({ ...input, ...(chosenDesign ? { design: chosenDesign } : {}),
          ...(aiDetails ? { description: aiDetails.description, dressCode: aiDetails.dressCode, giftNote: aiDetails.giftNote } : {}) }, token);
      onSaved(result.invitation);
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      else setError(problem instanceof Error ? problem.message : 'Could not save the invitation.');
    } finally { setBusy(false); }
  }

  return <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <FloatingBackFrame label="Cancel" onBack={cancel} disabled={busy}>{onScroll => (
    <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[styles.content, floatingBackSpacing]} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
            <Text style={styles.eyebrow}>Invitation</Text>
      <Text accessibilityRole="header" style={styles.heading}>{invitation ? 'Edit details' : 'Quick setup'}</Text>
      <Text style={styles.description}>{invitation ? 'Update your invitation details.' : 'Start a private draft. You can add more details later.'}</Text>
      {!invitation && <EventAssist token={token} timeZone={timeZone} onApply={suggestion => {
        setTitle(suggestion.title); setOccasion(suggestion.occasion); setLocation(suggestion.location);
        const parts = suggestion.startsAtLocal.split('T');
        setDate(parts[0] || ''); setTime(parts[1] || ''); setAiDetails(suggestion);
      }} />}
      {!invitation && previewCard && <View style={styles.previewPanel}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPreview }}
          onPress={() => setShowPreview(value => !value)} style={styles.disclosure}>
          <View style={styles.disclosureCopy}>
            <Text style={styles.label}>Live preview</Text>
            <Text style={styles.zoneText}>Examples update as you fill in details</Text>
          </View>
          <DisclosureChevron expanded={showPreview} />
        </Pressable>
        {showPreview && <View accessible={false} style={styles.previewArt}>
          <CardArtwork card={previewCard} width={160} designSlug={previewDesign?.slug} />
        </View>}
      </View>}
      <View style={styles.setupPanel}>
      <Field label="Event title" value={title} onChange={setTitle} placeholder="e.g. Maya’s 30th Birthday" maxLength={100} required />
      <View style={styles.field}>
        <Text style={styles.label}>Date and time (optional)</Text>
        <Pressable accessibilityRole="button" onPress={openPicker} style={styles.inputButton}>
          <Text style={styles.inputText}>{date ? displayWallTime(date, time) : 'Choose date and time'}</Text>
        </Pressable>
        {!date ? <Text style={styles.setupHint}>Example · June 20, 3:00 PM</Text> : null}
        {date ? <Pressable accessibilityRole="button" onPress={() => { setDate(''); setTime(''); }} style={styles.clear}>
          <Text style={styles.backText}>Clear date and time</Text>
        </Pressable> : null}
        <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setZoneQuery(''); setZoneOpen(true); }}
          style={styles.zoneButton} accessibilityLabel={`Change time zone, ${timeZone}`}>
          <Text style={styles.zoneText}>Time zone · {timeZone.replace(/_/g, ' ')}</Text>
          <Text style={styles.backText}>Change</Text>
        </Pressable>
      </View>
      <Field label="Location (optional)" value={location} onChange={setLocation} placeholder="e.g. The Garden House, Manila" maxLength={160} />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }}
        accessibilityHint="Host name, occasion and street address"
        onPress={() => setDetailsOpen(open => !open)} style={styles.disclosure}>
        <View style={styles.disclosureCopy}>
          <Text style={styles.label}>Additional details</Text>
          <Text style={styles.zoneText}>Host, occasion and address</Text>
        </View>
        <DisclosureChevron expanded={detailsOpen} />
      </Pressable>
      {detailsOpen ? <MotionReveal style={styles.extra}>
        <Field label="Host name (optional)" value={host} onChange={setHost} placeholder="e.g. Maya Santos" maxLength={100} />
        <Field label="Occasion (optional)" value={occasion} onChange={setOccasion} placeholder="e.g. Birthday celebration" maxLength={100} />
        <Field label="Street address (optional)" value={address} onChange={setAddress} placeholder="e.g. 12 Garden Street, Manila" maxLength={200} />
      </MotionReveal> : null}
      </View>
    </ScrollView>
    )}</FloatingBackFrame>
    <View style={styles.footer}>
      {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
      <Pressable accessibilityRole="button" disabled={busy || !title.trim()} onPress={() => void save()}
        accessibilityState={{ disabled: busy || !title.trim(), busy }}
        style={[styles.save, (busy || !title.trim()) && styles.disabled]}>
        <Text style={styles.saveText}>{busy ? 'Saving…' : invitation ? 'Save changes' : 'Create draft'}</Text>
      </Pressable>
    </View>
    <Modal visible={zoneOpen} animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={() => setZoneOpen(false)}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.zoneModal} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.zoneHeader}>
          <Text accessibilityRole="header" style={styles.zoneTitle}>Time zone</Text>
          <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setZoneOpen(false); }} style={styles.clear}>
            <Text style={styles.backText}>Done</Text>
          </Pressable>
        </View>
        <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" value={zoneQuery} onChangeText={setZoneQuery} placeholder="Search time zones"
          accessibilityLabel="Search time zones" placeholderTextColor="#756B60" style={styles.input}
          autoCapitalize="none" autoCorrect={false} />
        <FlatList data={filteredZones} keyExtractor={item => item} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={styles.description}>No matching time zones.</Text>}
          renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: item === timeZone }}
            onPress={() => { setTimeZone(item); Keyboard.dismiss(); setZoneOpen(false); }}
            style={styles.zoneRow}>
            <Text style={styles.inputText}>{item.replace(/_/g, ' ')}</Text>
            {item === timeZone ? <Text style={styles.backText}>Selected</Text> : null}
          </Pressable>} />
      </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
    {Platform.OS === 'ios' ? <Modal visible={picker === 'ios'} transparent animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={() => setPicker(null)}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text accessibilityRole="header" style={styles.label}>Choose date and time</Text>
          {picker === 'ios' ? <DateTimePicker value={pickerValue} mode="datetime" display="spinner"
            timeZoneName={timeZone.trim()} onChange={(_, value) => { if (value) setPickerValue(value); }} /> : null}
          <View style={styles.modalActions}>
            <Pressable accessibilityRole="button" onPress={() => setPicker(null)} style={styles.clear}>
              <Text style={styles.backText}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => acceptPicker(pickerValue)} style={styles.clear}>
              <Text style={styles.backText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal> : picker === 'date' || picker === 'time' ? <DateTimePicker
      value={pickerValue} mode={picker} timeZoneName={timeZone.trim()}
      onChange={(event, value) => {
        if (event.type === 'dismissed' || !value) { setPicker(null); return; }
        if (picker === 'date') { setPickerValue(value); setPicker('time'); }
        else acceptPicker(value);
      }} /> : null}
  </KeyboardAvoidingView>;
}

function Field({ label, value, onChange, placeholder, maxLength, required = false }: {
  label: string; value: string; onChange: (value: string) => void; placeholder: string; maxLength: number; required?: boolean;
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel={label} style={styles.input} value={value} onChangeText={onChange}
      placeholder={placeholder} placeholderTextColor="#756B60" maxLength={maxLength} />
    {required && !value.trim() ? <Text style={styles.setupHint}>Required to create or save the invitation.</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  setupPanel: { backgroundColor: theme.colors.surface, borderColor: theme.colors.line, borderWidth: 1,
    borderRadius: 16, padding: 18, gap: 14 },
  flex: { flex: 1 },
  content: { padding: 22, paddingBottom: 36, gap: 13 },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: theme.colors.accentText, fontWeight: '600', fontFamily: theme.fonts.ui, fontSize: 15 },
  eyebrow: { color: theme.colors.accentText, fontWeight: '700', fontFamily: theme.fonts.ui, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase' },
  heading: { color: theme.colors.ink, fontFamily: theme.fonts.display, fontSize: 31, lineHeight: 36 },
  description: { color: theme.colors.muted, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 22 },
  field: { gap: 6 },
  previewPanel: { gap: 8 },
  previewArt: { alignItems: 'center', paddingVertical: 12, backgroundColor: theme.colors.surface, borderRadius: 16 },
  label: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 14, fontWeight: '600' },
  setupHint: { color: '#87480e', fontFamily: theme.fonts.ui, fontSize: 13, lineHeight: 19 },
  input: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 12,
    paddingHorizontal: 14, backgroundColor: theme.colors.surface, color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 16 },
  inputButton: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 12,
    paddingHorizontal: 14, backgroundColor: theme.colors.surface, justifyContent: 'center' },
  inputText: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 16 },
  clear: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  zoneButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  zoneText: { color: theme.colors.muted, fontFamily: theme.fonts.ui, fontSize: 14, flex: 1 },
  disclosure: { minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  disclosureCopy: { flex: 1, gap: 2 },
  extra: { gap: 13 },
  footer: { paddingHorizontal: 22, paddingVertical: 10, gap: 8, borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.line, backgroundColor: theme.colors.paper },
  zoneModal: { flex: 1, backgroundColor: theme.colors.paper, paddingHorizontal: 22, paddingTop: 12, gap: 12 },
  zoneHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  zoneTitle: { color: theme.colors.ink, fontFamily: theme.fonts.display, fontSize: 28 },
  zoneRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.line },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 22, backgroundColor: '#0006' },
  modalCard: { padding: 18, borderRadius: 18, backgroundColor: theme.colors.surface, gap: 8 },
  modalActions: { flexDirection: 'row', justifyContent: 'space-between' },
  error: { color: theme.colors.danger, fontFamily: theme.fonts.ui, fontSize: 14, lineHeight: 20 },
  save: { minHeight: 48, borderRadius: 24, backgroundColor: theme.colors.ink, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: theme.colors.surface, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.5 },
});
