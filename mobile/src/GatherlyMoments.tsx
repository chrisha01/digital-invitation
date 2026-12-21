import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import ModerationActions from './ModerationActions';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, BackHandler, FlatList, Image, Modal, Platform, Pressable,
  ScrollView, Share, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { apiOrigin, ApiError } from './api';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { workspaceTheme as theme } from './workspace-theme';
import { ContentSkeleton, DisclosureChevron, MotionReveal } from './WorkspaceMotion';
import WorkspaceIcon from './WorkspaceIcon';

type Props = { id: string; token: string; onBack: () => void; onExpired: () => void };
type CameraEvent = {
  title: string; startsAt: string | null; opensAt: string | null; closesAt: string | null;
  revealAt: string | null; manualRevealPaused: boolean; status: 'scheduled' | 'collecting' | 'closed' | 'revealed';
  shotLimit: number;
};
type Photo = { id: string; guestId: string; capturedAt: string };
type Album = {
  available: boolean; event: CameraEvent | null; guestUrl: string | null;
  stats: { photos: number; guests: number }; photos: Photo[];
};
type Timing = { opensAt: string | null; closesAt: string | null; revealAt: string | null };
type TimingKey = keyof Timing;
const timingLabels: Record<TimingKey, string> = { opensAt: 'Camera opens', closesAt: 'Camera closes', revealAt: 'Album reveals' };
const timingKeys: TimingKey[] = ['opensAt', 'closesAt', 'revealAt'];
const limits = [3, 5, 8, 10];
const c = theme.colors;

function dateLabel(value: string | null | undefined) {
  if (!value) return 'Not set';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }) : 'Date unavailable';
}
function Action({ title, onPress, primary, disabled, danger }: {
  title: string; onPress: () => void; primary?: boolean; disabled?: boolean; danger?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [s.action, primary && s.primary, disabled && s.disabled, pressed && s.pressed]}>
    <Text style={[s.actionText, primary && s.primaryText, danger && s.danger]}>{title}</Text>
  </Pressable>;
}

function QrMark() {
  return <SvgXml width={20} height={20} xml={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + c.ink + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v3m-4 4h4v-2m-7 2v-2"/></svg>'} />;
}

export default function GatherlyMoments({ id, token, onBack, onExpired }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const stackShareActions = width < 350 || fontScale > 1.35;
  const [album, setAlbum] = useState<Album | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [timing, setTiming] = useState<Timing | null>(null);
  const [picker, setPicker] = useState<{ key: TimingKey; mode: 'date' | 'time' | 'datetime'; value: Date } | null>(null);
  const [selected, setSelected] = useState<Photo | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qr, setQr] = useState('');
  const [qrError, setQrError] = useState('');
  const [planBlocked, setPlanBlocked] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [reduceMotion, setReduceMotion] = useState(true);
  const inFlight = useRef(false);
  const request = useCallback(async (method: 'GET' | 'POST' | 'PATCH' = 'GET', body?: object, signal?: AbortSignal): Promise<Album> => {
    const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/moments', {
      method, signal, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => null) as (Album & { error?: string }) | null;
    if (!response.ok) throw new ApiError(data?.error || 'Could not update Moments.', response.status);
    if (!data || !Array.isArray(data.photos)) throw new Error('Gatherly returned an unexpected response.');
    return data;
  }, [id, token]);
  const report = useCallback((problem: unknown) => {
    if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
    if (problem instanceof ApiError && problem.status === 403) { setPlanBlocked(true); return; }
    setError(problem instanceof Error ? problem.message : 'Could not reach Gatherly. Please try again.');
  }, [onExpired]);
  useEffect(() => {
    const controller = new AbortController();
    void request('GET', undefined, controller.signal).then(data => {
      if (!controller.signal.aborted) { setAlbum(data); setNow(Date.now()); }
    })
      .catch(problem => { if (!controller.signal.aborted) report(problem); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, report]);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!qrOpen) return;
    const controller = new AbortController();
    void fetchWithDeadline(apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/moments?qr=1', {
      signal: controller.signal, headers: { Authorization: 'Bearer ' + token },
    }).then(async response => {
      if (response.status === 401) { onExpired(); return; }
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/svg+xml')) throw new Error();
      const xml = await response.text();
      if (!controller.signal.aborted) setQr(xml);
    }).catch(() => { if (!controller.signal.aborted) setQrError('Could not load the QR code. Close and try again.'); });
    return () => controller.abort();
  }, [qrOpen, id, token, onExpired]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!inFlight.current) onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);
  const opensAt = album?.event?.opensAt;
  useEffect(() => {
    if (!opensAt) return;
    const delay = Date.parse(opensAt) - Date.now();
    if (!Number.isFinite(delay) || delay <= 0) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(delay + 1000, 2147483647));
    return () => clearTimeout(timer);
  }, [opensAt]);
  async function mutate(method: 'POST' | 'PATCH', body: object, success: string) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const next = await request(method, body);
      setAlbum(next); setNow(Date.now()); setNotice(success); setTiming(null); setSelected(null);
    } catch (problem) { report(problem); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function refresh() {
    if (inFlight.current) return;
    setLoading(true); setError(''); setNotice('');
    try { setAlbum(await request()); setNow(Date.now()); } catch (problem) { report(problem); }
    finally { setLoading(false); }
  }
  function confirmAction(action: 'close' | 'reveal' | 'hide' | 'removePhoto', photoId?: string) {
    const details = {
      close: ['Close the camera?', 'Guests will no longer be able to add photos.', 'Close camera'],
      reveal: ['Reveal the album?', 'Everyone with the guest link can see the photos. The camera will close.', 'Reveal album'],
      hide: ['Hide the album?', 'Guests will no longer see the photos. You can reveal the album again later.', 'Hide album'],
      removePhoto: ['Delete this photo?', 'This photo will be permanently removed from the album.', 'Delete photo'],
    }[action];
    Alert.alert(details[0], details[1], [{ text: 'Cancel', style: 'cancel' }, {
      text: details[2], style: 'destructive', onPress: () => void mutate('POST', { action, ...(photoId ? { photoId } : {}) },
        action === 'removePhoto' ? 'Photo deleted.' : 'Album updated.'),
    }]);
  }
  async function share() {
    if (!album?.guestUrl) return;
    try { await Share.share({ message: album.guestUrl, url: Platform.OS === 'ios' ? album.guestUrl : undefined }); }
    catch { setError('Could not open sharing. Please try again.'); }
  }
  function editTiming() {
    if (!album?.event) return;
    const { opensAt, closesAt, revealAt } = album.event;
    setTiming({ opensAt, closesAt, revealAt }); setError(''); setNotice('');
  }
  function openPicker(key: TimingKey) {
    const value = timing?.[key] ? new Date(timing[key]!) : new Date();
    setPicker({ key, mode: Platform.OS === 'ios' ? 'datetime' : 'date', value });
  }
  function saveTiming() {
    if (!timing) return;
    const values = timingKeys.map(key => timing[key]);
    if (values.some(Boolean) && (!values.every(Boolean) || !(Date.parse(values[0]!) < Date.parse(values[1]!) && Date.parse(values[1]!) < Date.parse(values[2]!)))) {
      setError('Set all three times in order, or clear all times for manual controls.'); return;
    }
    void mutate('PATCH', { action: 'schedule', ...timing }, 'Timing saved.');
  }
  function closeTiming() {
    if (busy) return;
    const original = album?.event;
    const changed = timing && original && timingKeys.some(key => timing[key] !== original[key]);
    const close = () => { setTiming(null); setPicker(null); setError(''); };
    if (changed) Alert.alert('Discard timing changes?', 'Your saved camera timing will stay unchanged.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: close },
    ]);
    else close();
  }
  const event = album?.event;
  const revealed = event?.status === 'revealed';
  const windowLocked = !!event && (revealed || event.status === 'closed' || !!(event.opensAt && Date.parse(event.opensAt) <= now));
  const photoSource = (photo: Photo) => ({
    uri: apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/moments?photoId=' + encodeURIComponent(photo.id),
    headers: { Authorization: 'Bearer ' + token },
  });
  return <SafeAreaView style={s.root} edges={['left', 'right']}>
    <FloatingBackFrame label="Invitation" onBack={onBack} disabled={busy}>{onScroll =>
    <FlatList data={album?.photos ?? []} numColumns={3} keyExtractor={photo => photo.id}
      contentContainerStyle={[s.content, floatingBackSpacing]} onScroll={onScroll} scrollEventThrottle={16} columnWrapperStyle={s.grid}
      ListHeaderComponent={<View style={s.header}>
      <View style={s.pageIntro}>
        <Text accessibilityRole="header" style={s.title}>Gatherly Moments</Text>
        <Text style={s.body}>Your event’s shared camera</Text>
      </View>
      {loading && !album && <ContentSkeleton kind="album" label="Loading Moments" />}
      {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
      {!!notice && <InlineFeedback tone="info">{notice}</InlineFeedback>}
      {planBlocked && <View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>Suite plan</Text>
        <Text style={s.body}>Gatherly Moments is available on the Suite plan.</Text>
      </View>}
      {!loading && !album && !planBlocked && <Action title="Try again" onPress={() => void refresh()} />}
      {album && !event && <View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>Set up your camera</Text>
        <Text style={s.body}>Give guests a shared camera for photos from the event.</Text>
        <Action title={busy ? 'Setting up…' : 'Create camera'} primary disabled={busy}
          onPress={() => void mutate('POST', { action: 'create' }, 'Camera created.')} />
      </View>}
      {event && <>
        <View style={s.hero}>
          <View style={s.status}>
            <View style={[s.statusDot, event.status === 'collecting' && !event.manualRevealPaused && s.liveDot]} />
            <Text style={s.eyebrow}>{event.status === 'revealed' ? 'Album revealed' : event.manualRevealPaused ? 'Album hidden' :
              event.status === 'scheduled' ? 'Scheduled' : event.status === 'collecting' ? 'Camera open' : 'Camera closed'}</Text>
          </View>
          <Text accessibilityRole="header" style={s.heading}>{event.title}</Text>
          <View style={s.metrics}>
            <View style={s.metric}><WorkspaceIcon name="image" size={18} color={c.accentText} />
              <Text style={s.value}>{album?.stats.photos ?? 0} photos</Text></View>
            <View style={s.metricDivider} />
            <View style={s.metric}><WorkspaceIcon name="users" size={18} color={c.accentText} />
              <Text style={s.value}>{album?.stats.guests ?? 0} guests</Text></View>
          </View>
          <View style={[s.shareRow, stackShareActions && s.shareStack]}>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !album?.guestUrl }}
              disabled={busy || !album?.guestUrl} onPress={() => void share()}
              style={({ pressed }) => [s.sharePrimary, (busy || !album?.guestUrl) && s.disabled, pressed && s.pressed]}>
              <WorkspaceIcon name="share" size={19} color={c.surface} /><Text style={[s.actionText, s.primaryText]}>Share guest link</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Show guest QR code"
              accessibilityState={{ disabled: busy || !album?.guestUrl }} disabled={busy || !album?.guestUrl}
              onPress={() => { setQr(''); setQrError(''); setQrOpen(true); }}
              style={({ pressed }) => [s.qrAction, (busy || !album?.guestUrl) && s.disabled, pressed && s.pressed]}>
              <QrMark /><Text style={s.actionText}>QR</Text>
            </Pressable>
          </View>
          <View style={s.manageRow}>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy}
              onPress={() => confirmAction(revealed ? 'hide' : 'reveal')} style={({ pressed }) => [s.quietAction, busy && s.disabled, pressed && s.pressed]}>
              <WorkspaceIcon name="eye" size={18} color={c.accentText} />
              <Text style={s.quietText}>{revealed ? 'Hide album' : 'Reveal album'}</Text>
            </Pressable>
            {event.status === 'collecting' && <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy}
              onPress={() => confirmAction('close')} style={({ pressed }) => [s.quietAction, busy && s.disabled, pressed && s.pressed]}>
              <WorkspaceIcon name="camera" size={18} color={c.accentText} /><Text style={s.quietText}>Close camera</Text>
            </Pressable>}
          </View>
        </View>
        <View style={s.panel}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: settingsOpen }}
            onPress={() => setSettingsOpen(value => !value)} style={s.disclosure}>
            <View style={s.settingsLabel}><WorkspaceIcon name="sliders" size={21} color={c.accentText} />
              <Text accessibilityRole="header" style={s.subheading}>Camera settings</Text></View>
            <DisclosureChevron expanded={settingsOpen} />
          </Pressable>
          {settingsOpen && <MotionReveal>
          <Text style={s.body}>Shots per guest</Text>
          <View style={s.choices}>{Array.from(new Set([...limits, event.shotLimit])).sort((a, b) => a - b).map(limit => <Pressable key={limit} accessibilityRole="button"
            accessibilityState={{ selected: event.shotLimit === limit, disabled: busy || revealed || event.status === 'closed' }}
            disabled={busy || revealed || event.status === 'closed'} onPress={() =>
              void mutate('PATCH', { action: 'shotLimit', shotLimit: limit }, 'Shot limit updated.')}
            style={[s.choice, event.shotLimit === limit && s.primary]}>
            <Text style={[s.actionText, event.shotLimit === limit && s.primaryText]}>{limit}</Text>
          </Pressable>)}</View>
          <Text accessibilityRole="header" style={s.subheading}>Timing</Text>
          {timingKeys.map(key => <View key={key} style={s.line}>
            <Text style={s.body}>{timingLabels[key]}</Text><Text style={s.value}>{dateLabel(event[key])}</Text>
          </View>)}
          <Action title="Edit timing" disabled={busy || revealed} onPress={editTiming} />
          </MotionReveal>}
        </View>
        <View style={s.albumSection}>
          <View style={s.albumHeader}>
            <Text accessibilityRole="header" style={[s.heading, s.albumTitle]}>{revealed ? 'Revealed photos' : 'Private preview'}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Refresh album" accessibilityState={{ disabled: busy || loading }}
              disabled={busy || loading} onPress={() => void refresh()} style={({ pressed }) => [s.refresh, pressed && s.pressed]}>
              <Text style={s.quietText}>Refresh</Text>
            </Pressable>
          </View>
          {!album?.photos.length && <View style={s.empty}>
            <View style={s.emptyArt}><WorkspaceIcon name="image" size={27} color={c.accentText} /></View>
            <Text style={s.emptyTitle}>No photos yet</Text>
            <Text style={[s.body, s.emptyCopy]}>Guest photos will appear here when they add them to the camera.</Text>
          </View>}
        </View>
      </>}
      </View>}
      renderItem={({ item, index }) => <Pressable accessibilityRole="button" accessibilityLabel={'View photo ' + (index + 1)}
        onPress={() => setSelected(item)} style={s.thumbnail}>
        <Image source={photoSource(item)} resizeMode="cover" style={s.image} />
      </Pressable>}
      ListFooterComponent={<View style={s.footer}>
      {album && !event && <Action title="Refresh album" disabled={busy || loading} onPress={() => void refresh()} />}
      {busy && <ActivityIndicator color={c.accentText} accessibilityLabel="Updating Moments" />}
      </View>} />}</FloatingBackFrame>
    <Modal visible={!!timing} animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={closeTiming}>
      <SafeAreaView style={s.root}>
        <ScrollView contentContainerStyle={s.content}>
          <Text accessibilityRole="header" style={s.title}>Event timing</Text>
          <Text style={s.body}>Times use your device’s time zone. Set all three or clear them for manual controls.</Text>
          {windowLocked && <Text style={s.body}>The camera window is fixed. You can change or remove the scheduled reveal.</Text>}
          {timing && timingKeys.map(key => {
            const locked = windowLocked && key !== 'revealAt';
            return <View key={key} style={s.panel}>
              <Text style={s.subheading}>{timingLabels[key]}</Text>
              <Text style={s.body}>{dateLabel(timing[key])}</Text>
              <Action title="Choose date and time" disabled={busy || locked} onPress={() => openPicker(key)} />
              <Action title="Clear" disabled={busy || locked || !timing[key]} onPress={() => setTiming({ ...timing, [key]: null })} />
            </View>;
          })}
          {picker && <View style={s.panel}>
            <DateTimePicker value={picker.value} mode={picker.mode} display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(change, value) => {
                if (change.type === 'dismissed' || !value) { setPicker(null); return; }
                if (Platform.OS === 'android' && picker.mode === 'date') { setPicker({ ...picker, value, mode: 'time' }); return; }
                if (Platform.OS === 'android') {
                  setTiming(current => current && ({ ...current, [picker.key]: value.toISOString() })); setPicker(null);
                } else setPicker({ ...picker, value });
              }} />
            {Platform.OS === 'ios' && <Action title="Done" onPress={() => {
              setTiming(current => current && ({ ...current, [picker.key]: picker.value.toISOString() })); setPicker(null);
            }} />}
          </View>}
          {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
          <Action title={busy ? 'Saving…' : 'Save timing'} primary disabled={busy || !!picker} onPress={saveTiming} />
          <Action title="Use manual controls" disabled={busy || !!picker} onPress={() => setTiming({ opensAt: null, closesAt: null, revealAt: null })} />
          <Action title="Cancel" disabled={busy} onPress={closeTiming} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
    <Modal visible={qrOpen} animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setQrOpen(false)}>
      <SafeAreaView style={s.qrPage}>
        <Text accessibilityRole="header" style={s.title}>Guest QR code</Text>
        <Text style={s.body}>Guests can scan this code to open the shared camera.</Text>
        {qr ? <View style={s.qrCode} accessible accessibilityLabel="Guest camera QR code">
          <SvgXml xml={qr} width="100%" height="100%" />
        </View> : qrError ? <InlineFeedback tone="error">{qrError}</InlineFeedback> :
          <ActivityIndicator color={c.accentText} accessibilityLabel="Loading QR code" />}
        <Action title="Close" onPress={() => setQrOpen(false)} />
      </SafeAreaView>
    </Modal>
    <Modal visible={!!selected} animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => { if (!busy) setSelected(null); }}>
      <SafeAreaView style={s.viewer}>
        {selected && <>
          <Image source={photoSource(selected)} resizeMode="contain" style={s.fullImage} />
          <View style={s.viewerActions}>
            <Action title="Close" disabled={busy} onPress={() => setSelected(null)} />
            {!revealed && <Action title="Delete photo" danger disabled={busy} onPress={() => confirmAction('removePhoto', selected.id)} />}
          </View>
            <ModerationActions token={token} target={{ targetType: 'moment', invitationId: id, targetId: selected.id }} />
          {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
        </>}
      </SafeAreaView>
    </Modal>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.paper },
  content: { padding: 20, paddingBottom: 40, gap: 14 },
  header: { gap: 18 },
  pageIntro: { gap: 3 },
  back: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  link: { fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '600', color: c.accentText },
  title: { fontFamily: theme.fonts.display, fontSize: 31, lineHeight: 37, color: c.ink },
  panel: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 18, gap: 12 },
  hero: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 18, gap: 12 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', backgroundColor: c.paperAlt, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.accentText },
  liveDot: { backgroundColor: '#397450' },
  metrics: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  metric: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricDivider: { width: StyleSheet.hairlineWidth, height: 18, backgroundColor: c.lineStrong },
  shareRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8, marginTop: 3 },
  shareStack: { flexDirection: 'column' },
  sharePrimary: { flex: 1, minHeight: 48, paddingHorizontal: 10, borderRadius: 24, backgroundColor: c.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  qrAction: { minHeight: 48, paddingHorizontal: 12, borderRadius: 24, borderWidth: 1, borderColor: c.lineStrong, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  manageRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 18, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingTop: 3 },
  quietAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  quietText: { fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600', color: c.accentText },
  settingsLabel: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
  albumSection: { gap: 10 },
  albumHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  albumTitle: { flexShrink: 1 },
  refresh: { minHeight: 44, paddingHorizontal: 4, justifyContent: 'center' },
  empty: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 16, alignItems: 'center', paddingHorizontal: 20, paddingVertical: 22, gap: 7 },
  emptyArt: { width: 48, height: 48, borderRadius: 14, backgroundColor: c.paperAlt, alignItems: 'center', justifyContent: 'center', marginBottom: 3 },
  emptyTitle: { fontFamily: theme.fonts.ui, fontSize: 17, fontWeight: '600', color: c.ink },
  emptyCopy: { textAlign: 'center', maxWidth: 300 },
  disclosure: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontFamily: theme.fonts.display, fontSize: 23, color: c.ink },
  subheading: { fontFamily: theme.fonts.ui, fontSize: 17, fontWeight: '600', color: c.ink },
  eyebrow: { fontFamily: theme.fonts.ui, fontSize: 12, fontWeight: '700', letterSpacing: 1, color: c.accentText, textTransform: 'uppercase' },
  body: { fontFamily: theme.fonts.ui, color: c.muted, fontSize: 15, lineHeight: 22 },
  value: { fontFamily: theme.fonts.ui, color: c.ink, fontSize: 15, fontWeight: '600' },
  line: { gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingTop: 8 },
  action: { minHeight: 48, borderRadius: 24, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: c.lineStrong },
  primary: { backgroundColor: c.ink, borderColor: c.ink },
  actionText: { fontFamily: theme.fonts.ui, color: c.ink, fontWeight: '600', fontSize: 16 },
  primaryText: { color: c.surface },
  danger: { color: c.danger },
  disabled: { opacity: .5 },
  pressed: { opacity: .75 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 48, minWidth: 50, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' },
  grid: { gap: 8 },
  footer: { gap: 12 },
  thumbnail: { width: '31%', aspectRatio: 1, borderRadius: 9, overflow: 'hidden', backgroundColor: c.paperAlt },
  image: { width: '100%', height: '100%' },
  viewer: { flex: 1, backgroundColor: c.paper, padding: 16, gap: 12 },
  qrPage: { flex: 1, backgroundColor: c.paper, padding: 24, justifyContent: 'center', gap: 18 },
  qrCode: { width: '100%', maxWidth: 360, aspectRatio: 1, alignSelf: 'center', backgroundColor: '#fff' },
  fullImage: { flex: 1, width: '100%' },
  viewerActions: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  error: { color: c.danger, fontSize: 15, lineHeight: 21 },
  notice: { color: '#315643', fontSize: 15 },
});
