import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { ContentSkeleton, DisclosureChevron, MotionReveal } from './WorkspaceMotion';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { workspaceTheme as theme } from './workspace-theme';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { apiOrigin, ApiError } from './api';
import { ensureContentRules } from './content-rules';

type Props = { id: string; token: string; onBack: () => void; onExpired: () => void };
type Audience = 'attending' | 'pending' | 'all';
type Blast = {
  id: string; subject: string; sentAt: string; status: string; recipients: number;
  delivered: number; failed: number; unknown: number;
};
type State = {
  counts: Record<Audience, number>; available: boolean; linksAvailable: boolean; history: Blast[];
};
type Result = { sent: number; failed: number; unknown: number; recipients: number };
const choices: { value: Audience; label: string }[] = [
  { value: 'attending', label: 'Attending' }, { value: 'pending', label: 'Awaiting reply' },
  { value: 'all', label: 'All guests' },
];

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}

export default function HostMessages({ id, token, onBack, onExpired }: Props) {
  const [data, setData] = useState<State | null>(null);
  const [audience, setAudience] = useState<Audience>('attending');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [includeLink, setIncludeLink] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [loading, setLoading] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const sending = useRef(false);

  const request = useCallback(async <T,>(payload?: unknown, signal?: AbortSignal): Promise<T> => {
    let response: Response;
    try {
      response = await fetchWithDeadline(apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/messages', {
        method: payload ? 'POST' : 'GET', signal,
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json',
          ...(payload ? { 'Content-Type': 'application/json' } : {}) },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
    } catch (problem) {
      if (signal?.aborted) throw problem;
      throw new Error('Could not reach Gatherly.');
    }
    const result = await response.json().catch(() => null) as (T & { error?: string }) | null;
    if (!response.ok) throw new ApiError(result?.error || 'Could not complete the request.', response.status);
    if (!result) throw new Error('Gatherly returned an unexpected response.');
    return result;
  }, [id, token]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const next = await request<State>(undefined, signal);
    if (signal?.aborted) return;
    setData(next);
    if (!next.linksAvailable) setIncludeLink(false);
  }, [request]);

  useEffect(() => {
    const controller = new AbortController();
    void request<State>(undefined, controller.signal).then(next => {
      if (controller.signal.aborted) return;
      setData(next);
      if (!next.linksAvailable) setIncludeLink(false);
    }).catch((problem: unknown) => {
      if (controller.signal.aborted) return;
      if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
      setError(problem instanceof Error ? problem.message : 'Could not load messages.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, onExpired]);

  async function refresh() {
    if (busy) return;
    setLoading(true); setError('');
    try { await load(); }
    catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
      setError(problem instanceof Error ? problem.message : 'Could not refresh messages.');
    } finally { setLoading(false); }
  }

  const count = data?.counts[audience] ?? 0;
  const ready = Boolean(data?.available && count && subject.trim() && body.trim() && !busy && !loading && !uncertain);

  async function send() {
    if (!ready || sending.current) return;
    sending.current = true;
    setBusy(true); setError(''); setNotice(''); Keyboard.dismiss();
    try {
      if (!await ensureContentRules(token)) return;
      const result = await request<Result>({ subject: subject.trim(), body: body.trim(), audience, includeLink, confirmed: true });
      setNotice(result.sent + ' of ' + result.recipients + ' submitted to the email provider.' +
        (result.failed ? ' ' + result.failed + ' failed.' : '') +
        (result.unknown ? ' ' + result.unknown + ' unconfirmed. Check the provider before retrying.' : ''));
      setSubject(''); setBody('');
      if (result.unknown) setUncertain(true);
      try { await load(); } catch { setError('Message history could not be refreshed. Refresh before sending again.'); setUncertain(true); }
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
      if (problem instanceof ApiError && [400, 404].includes(problem.status)) {
        setError(problem.message);
      } else {
        setUncertain(true);
        setError('Sending could not be confirmed. Review history and your email provider before trying again.');
        try { await load(); } catch { /* Keep the warning visible. */ }
      }
    } finally { sending.current = false; setBusy(false); }
  }

  function confirm() {
    if (!ready) return;
    const label = choices.find(choice => choice.value === audience)?.label.toLowerCase() ?? 'guests';
    Alert.alert('Send email?', 'Send to ' + count + ' ' + label + ' with an email address?', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Send email', onPress: () => void send() },
    ]);
  }
  const leave = useCallback(() => {
    if (busy) return;
    if (!subject.trim() && !body.trim()) { onBack(); return; }
    Alert.alert('Discard this email?', 'Your unsent message will be lost.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onBack },
    ]);
  }, [busy, subject, body, onBack]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => listener.remove();
  }, [leave]);

  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <FloatingBackFrame label="Invitation" onBack={leave}>{onScroll => (
    <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[s.content, floatingBackSpacing]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
            <Text accessibilityRole="header" style={s.title}>Guest emails</Text>
      <Text style={s.muted}>Send an update to guests on your invitation.</Text>
      {loading && !data ? <ContentSkeleton kind="form" label="Loading email settings" /> : null}
      {data && !data.available ? <Text style={s.warning}>Email sending is not configured yet.</Text> : null}
      {data?.available ? <View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>Compose email</Text>
        <Text style={s.label}>Recipients</Text>
        <View style={s.choices}>
          {choices.map(choice => <Pressable key={choice.value} accessibilityRole="radio"
            accessibilityState={{ checked: audience === choice.value, disabled: busy }} disabled={busy}
            onPress={() => setAudience(choice.value)} style={[s.choice, audience === choice.value && s.selected]}>
            <Text style={[s.choiceText, audience === choice.value && s.selectedText]}>{choice.label}</Text>
          </Pressable>)}
        </View>
        <Text style={s.muted}>{count} guest{count === 1 ? '' : 's'} with an email address</Text>
        <Text style={s.label}>Subject</Text>
        <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Email subject" value={subject} onChangeText={setSubject}
          editable={!busy} maxLength={140} placeholder="e.g. A note about the venue" placeholderTextColor="#756b60" style={s.input} />
        <Text style={s.label}>Message</Text>
        <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Email message" value={body} onChangeText={setBody}
          editable={!busy} maxLength={4000} multiline textAlignVertical="top"
          placeholder="Write your update…" placeholderTextColor="#756b60" style={[s.input, s.message]} />
        <View style={s.switchRow}>
          <View style={s.switchText}><Text style={s.label}>Include personal invitation links</Text>
            {!data.linksAvailable ? <Text style={s.muted}>Links are currently unavailable.</Text> : null}</View>
          <Switch accessibilityLabel="Include personal invitation links" value={includeLink}
            disabled={busy || !data.linksAvailable} onValueChange={setIncludeLink}
            trackColor={{ true: theme.colors.accentText, false: '#a69b8e' }} />
        </View>
        <Pressable accessibilityRole="button" disabled={!ready} accessibilityState={{ disabled: !ready, busy }}
          style={[s.primary, !ready && s.disabled]} onPress={confirm}>
          <Text style={s.primaryText}>{busy ? 'Sending…' : 'Review and send'}</Text>
        </Pressable>
      </View> : null}
      {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
      {notice ? <InlineFeedback tone="info">{notice}</InlineFeedback> : null}
      {uncertain ? <Pressable accessibilityRole="button" disabled={loading || busy}
        style={s.touch} onPress={() => Alert.alert('Allow another send?', 'Check your email provider and history first to avoid duplicate messages.', [
          { text: 'Cancel', style: 'cancel' }, { text: 'I have checked', onPress: () => { setUncertain(false); setError(''); } },
        ])}><Text style={s.link}>I have checked delivery</Text></Pressable> : null}
      {data ? <View style={s.panel}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: historyOpen }}
          onPress={() => setHistoryOpen(open => !open)} style={s.historyHeader}>
          <Text style={s.heading}>Send history ({data.history.length})</Text>
          <DisclosureChevron expanded={historyOpen} />
        </Pressable>
        {historyOpen ? <MotionReveal>
          <Pressable accessibilityRole="button" onPress={() => void refresh()} disabled={loading || busy} style={s.touch}>
            <Text style={s.link}>{loading ? 'Refreshing…' : 'Refresh history'}</Text>
          </Pressable>
          {data.history.length === 0 ? <Text style={s.muted}>No emails sent yet.</Text> : null}
          {data.history.map(item => <View key={item.id} style={s.history}>
            <Text style={s.label}>{item.subject}</Text>
            <Text style={s.muted}>{dateLabel(item.sentAt)} · {item.status}</Text>
            <Text style={s.muted}>{item.delivered} submitted · {item.failed} failed{item.unknown ? ' · ' + item.unknown + ' unconfirmed' : ''}</Text>
          </View>)}
        </MotionReveal> : null}
      </View> : null}
      {!data && !loading ? <Pressable accessibilityRole="button" onPress={() => void refresh()} style={s.touch}>
        <Text style={s.link}>Try again</Text>
      </Pressable> : null}
    </ScrollView>
    )}</FloatingBackFrame>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.paper },
  content: { padding: 22, paddingBottom: 44, gap: 13 },
  title: { fontSize: 31, lineHeight: 36, color: theme.colors.ink, fontFamily: theme.fonts.display },
  heading: { fontSize: 19, lineHeight: 24, fontWeight: '600', color: theme.colors.ink, fontFamily: theme.fonts.display },
  muted: { color: theme.colors.muted, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 22 },
  label: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600' },
  panel: { padding: 18, gap: 12, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 16, backgroundColor: theme.colors.surface },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minHeight: 48, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1, borderColor: theme.colors.lineStrong, justifyContent: 'center' },
  selected: { backgroundColor: theme.colors.ink, borderColor: theme.colors.ink },
  choiceText: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 14 }, selectedText: { color: theme.colors.surface },
  input: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.lineStrong, borderRadius: 12, paddingHorizontal: 14, color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 16 },
  message: { minHeight: 140, paddingTop: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  switchText: { flex: 1, gap: 4 },
  primary: { backgroundColor: theme.colors.ink, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: theme.colors.surface, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  touch: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '700' },
  warning: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontSize: 15 }, error: { color: theme.colors.danger, fontSize: 15, lineHeight: 22 },
  notice: { color: '#35543d', fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 22 },
  historyHeader: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  history: { padding: 14, gap: 4, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 14 },
});
