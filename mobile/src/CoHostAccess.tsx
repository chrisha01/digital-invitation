import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ContentSkeleton } from './WorkspaceMotion';
import { apiOrigin, ApiError } from './api';
import { workspaceTheme as theme } from './workspace-theme';

type Props = { id: string; token: string; onBack: () => void; onExpired: () => void };
type Roster = { owner: boolean; collaborators: string[]; pendingCollaborators: string[]; notice?: string };

async function request(id: string, token: string, method: 'GET' | 'POST' | 'DELETE', email?: string, signal?: AbortSignal): Promise<Roster> {
  const query = method === 'DELETE' && email ? `?${new URLSearchParams({ email })}` : '';
  let response: Response;
  try {
    response = await fetchWithDeadline(`${apiOrigin()}/api/mobile/invitations/${encodeURIComponent(id)}/cohosts${query}`, {
      method, signal, headers: { Accept: 'application/json', Authorization: `Bearer ${token}`,
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify({ email }) } : {}),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not reach Gatherly. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null) as (Roster & { error?: string }) | null;
  if (!response.ok) throw new ApiError(data?.error || 'Could not update co-host access.', response.status);
  if (!data || !Array.isArray(data.collaborators) || !Array.isArray(data.pendingCollaborators)) {
    throw new Error('Gatherly returned an unexpected response. Refresh the list before retrying.');
  }
  return data;
}

export default function CoHostAccess({ id, token, onBack, onExpired }: Props) {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const report = useCallback((problem: unknown) => {
    if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
    setError(problem instanceof Error ? problem.message : 'Could not update co-host access.');
  }, [onExpired]);
  useEffect(() => {
    const controller = new AbortController();
    request(id, token, 'GET', undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setRoster(result);
    }).catch(problem => { if (!controller.signal.aborted) report(problem); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, token, attempt, report]);

  function reload() { setLoading(true); setError(''); setNotice(''); setAttempt(n => n + 1); }
  async function change(method: 'POST' | 'DELETE', address: string) {
    if (busy || !roster?.owner) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await request(id, token, method, address);
      setRoster(result); setNotice(result.notice || 'Co-host removed.');
      if (method === 'POST') { setEmail(''); Keyboard.dismiss(); }
    } catch (problem) { report(problem); }
    finally { setBusy(false); }
  }
  function remove(address: string) {
    Alert.alert('Remove co-host access?', address, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void change('DELETE', address) },
    ]);
  }
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <FloatingBackFrame label="Invitation" onBack={onBack}>{onScroll => (
    <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[s.content, floatingBackSpacing]} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={s.title}>Co-hosts & access</Text>
      <Text style={s.description}>Co-hosts can manage guests and edit the invitation. Only the owner can change access.</Text>
      {loading && !roster ? <ContentSkeleton kind="guests" label="Loading co-host access" /> : null}
      {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
      {notice ? <InlineFeedback tone="info">{notice}</InlineFeedback> : null}
      {error ? <Pressable accessibilityRole="button" onPress={reload} disabled={busy || loading} style={s.back}>
        <Text style={s.link}>Refresh access list</Text></Pressable> : null}
      {roster ? <>
        <View style={s.panel}>
          <Text accessibilityRole="header" style={s.heading}>Who can manage this</Text>
          <Text style={s.description}>{roster.owner ? 'You are the owner' : 'You are a co-host'}</Text>
          {!roster.collaborators.length ? <Text style={s.description}>No co-hosts yet.</Text> : null}
          {roster.collaborators.map(address => <View key={address} style={s.row}>
            <View style={s.copy}><Text style={s.text}>{address}</Text>
              <Text style={s.description}>{roster.pendingCollaborators.includes(address) ? 'Pending acceptance' : 'Co-host'}</Text></View>
            {roster.owner ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => remove(address)} style={s.back}>
              <Text style={s.error}>Remove</Text></Pressable> : null}
          </View>)}
        </View>
        {roster.owner ? <View style={s.panel}>
          <Text accessibilityRole="header" style={s.heading}>Invite a co-host</Text>
          <Text style={s.description}>They’ll receive an email to accept access.</Text>
          <Text style={s.label}>Co-host email</Text>
          <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Co-host email" style={s.input} value={email} onChangeText={setEmail}
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false} placeholder="you@example.com"
            placeholderTextColor={theme.colors.muted} />
          <Pressable accessibilityRole="button" disabled={busy || !email.trim()} onPress={() => void change('POST', email.trim())}
            style={[s.primary, (busy || !email.trim()) && s.disabled]}>
            <Text style={s.primaryText}>{busy ? 'Saving…' : 'Invite co-host'}</Text>
          </Pressable>
        </View> : null}
      </> : null}
    </ScrollView>
    )}</FloatingBackFrame>
  </KeyboardAvoidingView>;
}

const c = theme.colors;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.paper }, content: { padding: 22, paddingBottom: 36, gap: 14 },
  back: { minHeight: 48, justifyContent: 'center' },
  link: { color: c.accentText, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '600' },
  title: { color: c.ink, fontFamily: theme.fonts.display, fontSize: 31, lineHeight: 36 },
  heading: { color: c.ink, fontFamily: theme.fonts.display, fontSize: 20, fontWeight: '600' },
  description: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 21 },
  panel: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingTop: 6 },
  copy: { flex: 1 }, text: { color: c.ink, fontFamily: theme.fonts.ui, fontSize: 16 },
  label: { color: c.ink, fontFamily: theme.fonts.ui, fontWeight: '600', fontSize: 15 },
  input: { minHeight: 48, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 12, paddingHorizontal: 14, color: c.ink, fontFamily: theme.fonts.ui, fontSize: 16 },
  primary: { minHeight: 48, backgroundColor: c.ink, borderRadius: 999, justifyContent: 'center', alignItems: 'center' },
  primaryText: { color: c.surface, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '600' },
  disabled: { opacity: .5 }, error: { color: c.danger, fontFamily: theme.fonts.ui, fontSize: 15 },
});
