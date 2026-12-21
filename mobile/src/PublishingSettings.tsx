import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { ContentSkeleton } from './WorkspaceMotion';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { workspaceTheme as theme } from './workspace-theme';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, BackHandler, KeyboardAvoidingView, Platform, Pressable,
  ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { apiOrigin, ApiError } from './api';
import { ensureContentRules } from './content-rules';

type Visibility = 'private' | 'public';
type Draft = {
  title: string; description: string; visibility: Visibility; publicArea: string;
  publicHost: string; allowRequests: boolean; hasPublicLocation: boolean;
};
type State = {
  allowed: boolean; owner: boolean; version: number; draft: Draft;
  published: { visibility: Visibility } | null;
};
type Action = 'save' | 'publish' | 'unpublish';
type Props = { id: string; token: string; onBack: () => void; onExpired: () => void; onEditPage?: () => void };

async function request(id: string, token: string, body?: unknown, signal?: AbortSignal): Promise<State> {
  let response: Response;
  try {
    response = await fetchWithDeadline(apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/publishing', {
      method: body ? 'PATCH' : 'GET',
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token,
        ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal,
    });
  } catch (problem) {
    if (signal?.aborted) throw problem;
    throw new Error('Could not reach Gatherly. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null) as (State & { error?: string }) | null;
  if (!response.ok) throw new ApiError(data?.error || 'Could not update publishing settings.', response.status);
  if (!data?.draft) throw new Error('Gatherly returned an unexpected response.');
  return data;
}

function Button({ title, onPress, primary, disabled }: {
  title: string; onPress: () => void; primary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={[s.button, primary ? s.primary : s.textButton, disabled && s.disabled]}>
    <Text style={[s.buttonText, primary && s.primaryText]}>{title}</Text>
  </Pressable>;
}

export default function PublishingSettings({ id, token, onBack, onExpired, onEditPage }: Props) {
  const [state, setState] = useState<State | null>(null);
  const [form, setForm] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [liveOptions, setLiveOptions] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const dirty = Boolean(state && form && JSON.stringify(state.draft) !== JSON.stringify(form));
  const report = useCallback((problem: unknown) => {
    if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
    setError(problem instanceof Error ? problem.message : 'Could not update publishing settings.');
  }, [onExpired]);

  useEffect(() => {
    const controller = new AbortController();
    request(id, token, undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) { setState(result); setForm(result.draft); }
    }).catch(problem => { if (!controller.signal.aborted) report(problem); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, token, attempt, report]);

  const leave = useCallback(() => {
    if (busy) return;
    if (!dirty) { onBack(); return; }
    Alert.alert('Discard changes?', 'Your saved Event Page draft will stay as it is.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onBack },
    ]);
  }, [busy, dirty, onBack]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => listener.remove();
  }, [leave]);

  function change(patch: Partial<Draft>) {
    setForm(previous => previous ? { ...previous, ...patch } : previous);
    setMessage(''); setError('');
  }
  async function submit(action: Action) {
    if (!state || !form || busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      if (action === 'publish' && !await ensureContentRules(token)) return;
      const { title, description, visibility, publicArea, publicHost, allowRequests } = form;
      const result = await request(id, token, {
        action, version: state.version,
        ...(action === 'unpublish' ? {} : { settings: { title, description, visibility, publicArea, publicHost, allowRequests } }),
      });
      setState(result);
      if (action !== 'unpublish') setForm(result.draft);
      setMessage(action === 'save' ? 'Draft saved.' : action === 'publish' ? 'Event Page published.' : 'Event Page unpublished.');
    } catch (problem) { report(problem); }
    finally { setBusy(false); }
  }
  function confirmPublish() {
    if (!form) return;
    const audience = form.visibility === 'public'
      ? 'Anyone can see this page in Discover. Its public sections, event date and background will be visible.'
      : 'Only hosts and invited guests with signed personal links can open this page.';
    Alert.alert(state?.published ? 'Update live Event Page?' : 'Publish Event Page?',
      audience + ' This publishes the entire saved draft, including sections edited on the web. The invitation stays private.', [
        { text: 'Cancel', style: 'cancel' },
        { text: state?.published ? 'Update live page' : 'Publish page', onPress: () => void submit('publish') },
      ]);
  }
  function confirmUnpublish() {
    Alert.alert('Unpublish Event Page?', 'Guests will lose access to the live page. Your draft and current edits are kept.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unpublish', style: 'destructive', onPress: () => void submit('unpublish') },
    ]);
  }
  function reload() {
    const start = () => { setError(''); setMessage(''); setLoading(true); setAttempt(n => n + 1); };
    if (dirty) Alert.alert('Reload settings?', 'Unsaved changes will be discarded.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Reload', style: 'destructive', onPress: start },
    ]);
    else start();
  }

  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <FloatingBackFrame label="Invitation" onBack={leave} disabled={busy}>{onScroll => (
    <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[s.content, floatingBackSpacing]} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={s.title}>Publishing settings</Text>
      <Text style={s.description}>Your invitation card and envelope stay private. Publish an Event Page separately.</Text>
      {loading && !state ? <ContentSkeleton kind="form" label="Loading publishing settings" /> : null}
      {!loading && !state ? <Button title="Try again" onPress={reload} /> : null}
      {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
      {message ? <InlineFeedback tone="success">{message}</InlineFeedback> : null}
      {state && form && !loading ? !state.allowed ? <View style={s.panel}>
        <Text style={s.heading}>Event Pages</Text>
        <Text style={s.description}>Available on the Letter and Suite plans. Manage your plan on the Gatherly website.</Text>
      </View> : <>
        <View style={s.panel}>
          {state.owner && state.published ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: liveOptions }}
            onPress={() => setLiveOptions(value => !value)} style={s.row}>
            <Text style={s.heading}>Live page</Text><Text style={s.link}>{liveOptions ? '−' : '+'}</Text>
          </Pressable> : <Text style={s.heading}>Live page</Text>}
          <Text style={s.description}>{state.published
            ? 'Published · ' + (state.published.visibility === 'public' ? 'Public' : 'Private')
            : 'Not published yet'}</Text>
          {state.owner && state.published && liveOptions
            ? <Button title="Unpublish page" disabled={busy} onPress={confirmUnpublish} /> : null}
        </View>
        <View style={s.panel}>
          <Text accessibilityRole="header" style={s.heading}>Page visibility</Text>
          {onEditPage ? <>
            <Text style={s.label}>{form.title || 'Untitled Event Page'}</Text>
            <Button title="Edit page content" disabled={busy || dirty} onPress={onEditPage} />
            {dirty ? <Text style={s.description}>Save your visibility changes before editing page content.</Text> : null}
          </> : <>
            <Text style={s.label}>Page title</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Page title" style={s.input} value={form.title} maxLength={100}
              onChangeText={title => change({ title })} placeholder="Event Page title" />
            <Text style={s.label}>Introduction</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Introduction" style={[s.input, s.multiline]} value={form.description}
              maxLength={1500} multiline onChangeText={description => change({ description })} placeholder="Welcome your guests" />
          </>}
          <View style={s.row}>
            <Text style={s.label}>Make Event Page public</Text>
            <Switch accessibilityLabel="Make Event Page public" value={form.visibility === 'public'}
              onValueChange={value => change({ visibility: value ? 'public' : 'private', ...(!value ? { allowRequests: false } : {}) })}
              trackColor={{ true: theme.colors.accentText }} />
          </View>
          <Text style={s.description}>{form.visibility === 'public'
            ? 'Anyone can find the published page in Discover. Review all sections before publishing.'
            : 'Only hosts and invited guests with signed personal links can open the published page.'}</Text>
          {form.visibility === 'public' ? <>
            <Text style={s.label}>Public city or area</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Public city or area" style={s.input} value={form.publicArea} maxLength={100}
              onChangeText={publicArea => change({ publicArea })} placeholder="Optional" />
            <Text style={s.label}>Public host name</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Public host name" style={s.input} value={form.publicHost} maxLength={100}
              onChangeText={publicHost => change({ publicHost })} placeholder="Optional" />
            {form.hasPublicLocation ? <Text style={s.description}>An approximate location from the web editor is also set for Nearby.</Text> : null}
            <View style={s.row}>
              <Text style={s.label}>Accept RSVP requests</Text>
              <Switch accessibilityLabel="Accept RSVP requests" value={form.allowRequests}
                onValueChange={allowRequests => change({ allowRequests })} trackColor={{ true: theme.colors.accentText }} />
            </View>
            <Text style={s.description}>Visitors can request an invitation for you to review.</Text>
          </> : null}
          <Text style={s.description}>Changes take effect on the live page only when the owner publishes.</Text>
        </View>
        {!state.owner ? <Text style={s.description}>Only the invitation owner can publish or unpublish.</Text> : null}
        {error ? <Button title="Reload settings" disabled={busy} onPress={reload} /> : null}
      </> : null}
    </ScrollView>
    )}</FloatingBackFrame>
    {state?.allowed && form && !loading ? <View style={s.footer}>
      {dirty && state.owner ? <Button title="Save draft" disabled={busy} onPress={() => void submit('save')} /> : null}
      {!state.owner && dirty ? <Button title={busy ? 'Saving…' : 'Save draft'} primary disabled={busy} onPress={() => void submit('save')} /> : null}
      {state.owner ? <Button title={busy ? 'Working…' : state.published ? 'Review & update live page' : 'Review & publish'} primary
        disabled={busy || !form.title.trim()} onPress={confirmPublish} /> : null}
      {state.owner && !form.title.trim() ? <Text style={s.description}>Add a page title before publishing.</Text> : null}
    </View> : null}
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  root: { flex: 1 },
  footer: { paddingHorizontal: 22, paddingVertical: 10, gap: 8, borderTopWidth: 1, borderColor: theme.colors.line },
  content: { padding: 22, paddingBottom: 40, gap: 14 },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600' },
  title: { color: theme.colors.ink, fontFamily: theme.fonts.display, fontSize: 31, lineHeight: 36 },
  heading: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 19, fontWeight: '600' },
  description: { color: theme.colors.muted, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 22 },
  panel: { padding: 18, gap: 12, backgroundColor: theme.colors.surface, borderColor: theme.colors.line, borderWidth: 1, borderRadius: 16 },
  label: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  input: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.lineStrong, borderRadius: 12, paddingHorizontal: 14,
    color: theme.colors.ink, backgroundColor: theme.colors.surface, fontFamily: theme.fonts.ui, fontSize: 16 },
  multiline: { minHeight: 96, textAlignVertical: 'top', paddingTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, gap: 8 },
  button: { minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: theme.colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  textButton: { borderWidth: 0 },
  primary: { backgroundColor: theme.colors.ink, borderColor: theme.colors.ink },
  buttonText: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '600' },
  primaryText: { color: theme.colors.surface },
  disabled: { opacity: .5 },
  error: { color: theme.colors.danger, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 21 },
  success: { color: '#315643', fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600' },
});
