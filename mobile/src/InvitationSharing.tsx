import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Modal, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { apiOrigin, ApiError } from './api';
import { designerApi, type DesignState } from './designer-api';
import { CardArtwork } from './StationeryPreview';
import EnvelopeOpeningPreview from './EnvelopeOpeningPreview';
import WebStationeryPreview from './WebStationeryPreview';
import { workspaceTheme as theme } from './workspace-theme';
import { ensureContentRules } from './content-rules';

type Visibility = 'private' | 'link-only' | 'public';

async function shareUrl(url: string, title: string) {
  try { await Share.share({ title, message: url }); }
  catch { Alert.alert('Could not share link', 'Please try again.'); }
}

function SharingIcon({ name, color }: { name: 'share' | 'users' | 'eye' | 'edit'; color: string }) {
  return <Svg width={20} height={20} viewBox="0 0 24 24" accessibilityElementsHidden>
    {name === 'share' ? <Path d="M12 15V3m-5 5 5-5 5 5M5 13v7h14v-7" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      : name === 'eye' ? <><Path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" fill="none" stroke={color} strokeWidth={1.7} /><Circle cx="12" cy="12" r="3" fill="none" stroke={color} strokeWidth={1.7} /></>
      : name === 'edit' ? <Path d="M4 20l4-1 12-12-3-3L5 16l-1 4Zm11-14 3 3" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      : <><Circle cx="9" cy="8" r="3" fill="none" stroke={color} strokeWidth={1.7} /><Path d="M2 20c0-4 3-6 7-6s7 2 7 6m1-15a3 3 0 0 1 0 6m2 3c3 1 4 3 4 6" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" /></>}
  </Svg>;
}

/** Request a signed personal link only when the host chooses to share it. */
export function ShareGuestLink({ id, guestId, name, token }: { id: string; guestId: string; name: string; token: string }) {
  const [busy, setBusy] = useState(false);
  async function share() {
    if (busy) return;
    setBusy(true);
    try {
      if (!await ensureContentRules(token)) return;
      const origin = apiOrigin();
      const response = await fetchWithDeadline(`${origin}/api/mobile/invitations/${encodeURIComponent(id)}/guest-link?guestId=${encodeURIComponent(guestId)}`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => null) as { path?: string; error?: string } | null;
      if (!response.ok) throw new Error(data?.error || 'Could not retrieve the guest link.');
      const path = data?.path;
      if (!path || !path.startsWith(`/i/${encodeURIComponent(id)}?`)) throw new Error('The guest link is unavailable.');
      const url = new URL(path, origin);
      if (url.origin !== origin || url.searchParams.get('g') !== guestId || !/^[A-Za-z0-9_-]{22}$/.test(url.searchParams.get('t') || '')) {
        throw new Error('The guest link is unavailable.');
      }
      await shareUrl(url.toString(), 'Share personal link');
    } catch (problem) { Alert.alert('Could not share link', problem instanceof Error ? problem.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  return <Pressable accessibilityRole="button" accessibilityLabel={`Share invitation link with ${name}`} disabled={busy}
    accessibilityState={{ disabled: busy }} onPress={() => void share()}
    style={s.secondary}>
    <SharingIcon name="share" color={theme.colors.ink} />
    <Text style={s.buttonText}>{busy ? 'Preparing link…' : 'Share personal link'}</Text>
  </Pressable>;
}

/** The generic link is never offered for a private invitation. Preview stays in the host app. */
export default function InvitationSharing({ id, token, visibility, onManageGuests, onEdit, onExpired }: {
  id: string; token: string; visibility?: Visibility; onManageGuests: () => void; onEdit: () => void; onExpired: () => void;
}) {
  const { width, height, fontScale } = useWindowDimensions();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [side, setSide] = useState<'card' | 'envelope'>('card');
  const [design, setDesign] = useState<DesignState | null>(null);
  const [host, setHost] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reduced, setReduced] = useState(true);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (!previewOpen) return;
    const controller = new AbortController();
    designerApi.current(id, token, controller.signal).then(result => {
      if (!controller.signal.aborted) { setDesign(result.design); setHost(result.invitation.host || ''); }
    }).catch((problem: unknown) => {
      if (controller.signal.aborted) return;
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      else setError(problem instanceof Error ? problem.message : 'Could not load the preview.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, token, previewOpen, attempt, onExpired]);

  function openPreview() {
    setSide('card'); setDesign(null); setError(null); setLoading(true); setPreviewOpen(true);
  }
  function retry() { setError(null); setLoading(true); setAttempt(n => n + 1); }
  const canShare = visibility === 'public' || visibility === 'link-only';
  const hasEnvelope = design?.envelope.enabled !== false;
  return <>
    <View style={s.actionSection}>
      <View style={s.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={canShare ? 'Share invitation' : 'Share using personal guest links'}
          accessibilityHint={canShare ? undefined : 'Opens guests to share a personal link'} style={({ pressed }) => [s.action, fontScale > 1.3 && s.largeAction, s.primaryAction, pressed && s.pressed]}
          onPress={canShare ? () => void shareUrl(`${apiOrigin()}/i/${encodeURIComponent(id)}`, 'Share invitation') : onManageGuests}>
          <SharingIcon name="share" color={theme.colors.surface} /><Text style={s.primaryText}>Share</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={({ pressed }) => [s.action, fontScale > 1.3 && s.largeAction, pressed && s.pressed]} onPress={onManageGuests}>
          <SharingIcon name="users" color={theme.colors.ink} /><Text style={s.buttonText}>Guests</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={({ pressed }) => [s.action, fontScale > 1.3 && s.largeAction, pressed && s.pressed]} onPress={onEdit}>
          <SharingIcon name="edit" color={theme.colors.ink} /><Text style={s.buttonText}>Edit</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" style={s.previewAction} onPress={openPreview}>
        <SharingIcon name="eye" color={theme.colors.ink} /><Text style={s.buttonText}>Preview as guest</Text>
      </Pressable>
    </View>
    <Modal visible={previewOpen} animationType={reduced ? 'none' : 'fade'} onRequestClose={() => setPreviewOpen(false)}>
      <SafeAreaView style={s.modal}>
        <View style={s.header}>
          <Text accessibilityRole="header" style={s.title}>Invitation preview</Text>
          <Pressable accessibilityRole="button" onPress={() => setPreviewOpen(false)} style={s.secondary}>
            <Text style={s.buttonText}>Close</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={s.preview}>
          {loading ? <ActivityIndicator color={theme.colors.accentText} accessibilityLabel="Loading preview" /> : null}
          {error ? <><InlineFeedback tone="error">{error}</InlineFeedback>
            <Pressable accessibilityRole="button" onPress={retry} style={s.secondary}><Text style={s.buttonText}>Try again</Text></Pressable></> : null}
          {design ? <>
            {hasEnvelope ? <View style={s.actions}>
              {(['card', 'envelope'] as const).map(part => <Pressable key={part} accessibilityRole="button"
                accessibilityState={{ selected: side === part }} onPress={() => setSide(part)}
                style={side === part ? s.primary : s.secondary}>
                <Text style={side === part ? s.primaryText : s.buttonText}>{part === 'card' ? 'Card' : 'Envelope'}</Text>
              </Pressable>)}
            </View> : null}
            <View style={[s.stage, { backgroundColor: design.backdrop.color1 }]}>
              {side === 'envelope' && hasEnvelope
                ? <EnvelopeOpeningPreview card={design.card} envelope={design.envelope} host={host} reduced={reduced} designSlug={design.designSlug} />
                : <WebStationeryPreview mode="card" card={design.card} designSlug={design.designSlug} backdrop={design.backdrop}
                  reduced={reduced} width={Math.max(120, Math.min(width - 80, (height - 250) / 1.4, 320))}
                  height={Math.max(120, Math.min(width - 80, (height - 250) / 1.4, 320)) * 1.4}
                  fallback={<CardArtwork card={design.card} designSlug={design.designSlug} width={Math.max(120, Math.min(width - 80, (height - 250) / 1.4, 320))} />} />}
            </View>
          </> : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </>;
}

const c = theme.colors;
const s = StyleSheet.create({
  actionSection: { gap: 4 },
  title: { color: c.ink, fontFamily: theme.fonts.display, fontSize: 21, fontWeight: '600', flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 6 },
  action: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', gap: 6, alignItems: 'center',
    justifyContent: 'center', borderRadius: 14, backgroundColor: c.paperAlt },
  largeAction: { flexDirection: 'column', minHeight: 64, paddingVertical: 8 },
  primaryAction: { backgroundColor: c.ink },
  primary: { minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 16, borderRadius: 24, backgroundColor: c.ink },
  pressed: { opacity: .75 },
  secondary: { minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 24, borderWidth: 1, borderColor: c.lineStrong },
  previewAction: { minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 4 },
  primaryText: { color: c.surface, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600' },
  buttonText: { color: c.ink, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600' },
  modal: { flex: 1, backgroundColor: c.paper },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingVertical: 8 },
  preview: { padding: 18, gap: 16, alignItems: 'center' },
  stage: { alignItems: 'center', padding: 12, borderRadius: 16, maxWidth: '100%' },
  error: { color: c.danger, fontFamily: theme.fonts.ui, fontSize: 15 },
});
