import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { workspaceTheme as theme } from './workspace-theme';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo, Alert, FlatList, Keyboard, KeyboardAvoidingView, Modal,
  Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiOrigin, ApiError } from './api';
import { ShareGuestLink } from './InvitationSharing';
import WorkspaceIcon from './WorkspaceIcon';
import Pressable from './IconInteraction';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { ContentSkeleton, MotionReveal } from './WorkspaceMotion';

type Guest = { id: string; name: string; email: string; status: string; approvalStatus?: string; checkedInAt?: string | null };
type Props = { id: string; token: string; onBack: () => void; onExpired: () => void;
  guestLimit: number; onGuestLimit: () => void };

function statusLabel(guest: Guest) {
  const value = guest.approvalStatus || guest.status;
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : 'Invited';
}

export default function GuestManager({ id, token, onBack, onExpired, guestLimit, onGuestLimit }: Props) {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedGuest, setExpandedGuest] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(true);
  const emailInput = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; listener.remove(); };
  }, []);

  const request = useCallback(async (method = 'GET', body?: unknown, guestId?: string, signal?: AbortSignal) => {
    const url = apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/guests' +
      (guestId ? '?guestId=' + encodeURIComponent(guestId) : '');
    let response: Response;
    try {
      response = await fetchWithDeadline(url, {
        method, signal, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (problem) {
      if (signal?.aborted) throw problem;
      throw new Error('Could not reach Gatherly. Check your connection and try again.');
    }
    const data = await response.json().catch(() => null) as { guests?: Guest[]; error?: string } | null;
    if (!response.ok) throw new ApiError(data?.error || 'Could not update guests.', response.status);
    if (!data?.guests) throw new Error('Gatherly returned an unexpected response.');
    return data.guests;
  }, [id, token]);

  useEffect(() => {
    const controller = new AbortController();
    request('GET', undefined, undefined, controller.signal)
      .then(rows => { if (!controller.signal.aborted) { setGuests(rows); setLoadError(null); } })
      .catch((problem: unknown) => {
        if (controller.signal.aborted) return;
        if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
        setLoadError(problem instanceof Error ? problem.message : 'Could not load guests.');
      })
      .finally(() => {
        if (!controller.signal.aborted) { setLoading(false); setRefreshing(false); }
      });
    return () => controller.abort();
  }, [request, revision, onExpired]);

  function retry() {
    if (loading || refreshing) return;
    setRefreshing(true); setLoadError(null); setRevision(value => value + 1);
  }
  function report(problem: unknown, inForm: boolean) {
    if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
    const message = problem instanceof Error ? problem.message : 'Could not update guests.';
    if (inForm) setFormError(message); else setError(message);
  }
  async function save(method: string, body?: unknown, guestId?: string) {
    if (busy) return;
    setBusy(true); setError(null); setFormError(null);
    try {
      setGuests(await request(method, body, guestId));
      if (method !== 'DELETE') { Keyboard.dismiss(); setFormOpen(false); }
      setEditing(null); setName(''); setEmail('');
      setLoadError(null);
    } catch (problem) { report(problem, method !== 'DELETE'); }
    finally { setBusy(false); }
  }
  async function checkIn(guest: Guest) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/check-in', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestId: guest.id, undo: Boolean(guest.checkedInAt) }),
      });
      const result = await response.json().catch(() => null) as { checkedInAt?: string | null; error?: string } | null;
      if (!response.ok) throw new ApiError(result?.error || 'Could not update check-in.', response.status);
      if (!result || !('checkedInAt' in result)) throw new Error('Refresh the guest list to confirm check-in.');
      setGuests(previous => previous.map(row => row.id === guest.id ? { ...row, checkedInAt: result.checkedInAt } : row));
    } catch (problem) { report(problem, false); }
    finally { setBusy(false); }
  }
  function openForm(guest?: Guest) {
    setExpandedGuest(null);
    setEditing(guest?.id ?? null); setName(guest?.name ?? ''); setEmail(guest?.email ?? '');
    setFormError(null); setError(null); setFormOpen(true);
  }
  function closeForm() {
    if (busy) return;
    Keyboard.dismiss();
    const original = guests.find(guest => guest.id === editing);
    if (name !== (original?.name ?? '') || email !== (original?.email ?? '')) {
      Alert.alert('Discard guest changes?', 'Your unsaved changes will be lost.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => { setFormOpen(false); setFormError(null); } },
      ]);
      return;
    }
    setFormOpen(false); setFormError(null);
  }
  function confirmRemove(guest: Guest) {
    setExpandedGuest(null);
    Alert.alert('Remove guest?', guest.name + ' will be removed from this invitation.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void save('DELETE', undefined, guest.id) },
    ]);
  }
  const visible = guests.filter(g => (g.name + ' ' + g.email).toLowerCase().includes(query.toLowerCase().trim()));
  const header = <View style={s.header}>
    <Text accessibilityRole="header" style={s.title}>Guest list</Text>
    <View style={s.headerActions}>
      <Text style={s.muted}>{guests.length} {guests.length === 1 ? 'guest' : 'guests'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={guests.length >= guestLimit ? 'Guest limit reached. View plan options' : 'Add guest'}
        disabled={busy || loading || Boolean(loadError)} onPress={() => guests.length >= guestLimit ? onGuestLimit() : openForm()}
        style={[s.addButton, (busy || loading) && s.disabled]}>
        <WorkspaceIcon name={guests.length >= guestLimit ? 'lock' : 'plus'} color={theme.colors.surface} size={18} />
        <Text style={s.primaryText}>{guests.length >= guestLimit ? 'Locked · Guest limit' : 'Add guest'}</Text>
      </Pressable>
    </View>
    {guests.length > 0 || query ? <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" style={s.input} value={query} onChangeText={setQuery}
      placeholder="Search guests" placeholderTextColor="#756B60" accessibilityLabel="Search guests"
      returnKeyType="search" clearButtonMode="while-editing" /> : null}
    {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
    {loadError ? <View style={s.notice}>
      <InlineFeedback tone="error">{loadError}</InlineFeedback>
      <Pressable accessibilityRole="button" onPress={retry} style={s.touch}><Text style={s.link}>Retry loading guests</Text></Pressable>
    </View> : null}
  </View>;
  return <View style={s.root}>
    <FloatingBackFrame label="Invitation" onBack={onBack}>{onScroll => <FlatList data={visible} keyExtractor={guest => guest.id}
      contentContainerStyle={[s.content, floatingBackSpacing]} onScroll={onScroll} scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled" ListHeaderComponent={header}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={retry} tintColor="#745531" />}
      ListEmptyComponent={loading ? <ContentSkeleton kind="guests" label="Loading guests" />
        : loadError ? undefined : <View style={s.notice}>
          <Text style={s.heading}>{query ? 'No matching guests' : 'No guests yet'}</Text>
          <Text style={s.muted}>{query ? 'Try another name or clear your search.' : 'Add a guest to start your list.'}</Text>
          {query ? <Pressable accessibilityRole="button" onPress={() => setQuery('')} style={s.touch}>
            <Text style={s.link}>Clear search</Text>
          </Pressable> : null}
        </View>}
      renderItem={({ item: guest }) => {
        const expanded = expandedGuest === guest.id;
        return <View style={s.panel}>
          <View style={s.guestRow}>
            <View style={s.guestCopy}>
              <Text style={s.heading}>{guest.name}</Text>
              <Text style={s.status}>RSVP · {statusLabel(guest)}{guest.checkedInAt ? ' · Checked in' : ''}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`${guest.checkedInAt ? 'Undo check-in for' : 'Check in'} ${guest.name}`}
              disabled={busy} onPress={() => void checkIn(guest)} style={s.rowAction}>
              <Text style={s.link}>{guest.checkedInAt ? 'Undo' : 'Check in'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`More actions for ${guest.name}`}
              accessibilityState={{ expanded }} onPress={() => setExpandedGuest(expanded ? null : guest.id)} style={s.moreButton}>
              <WorkspaceIcon name={expanded ? 'close' : 'more'} color={theme.colors.muted} size={20} />
            </Pressable>
          </View>
          {expanded ? <MotionReveal style={s.expanded}>
            {guest.email ? <Text style={s.muted}>{guest.email}</Text> : null}
            <ShareGuestLink id={id} guestId={guest.id} name={guest.name} token={token} />
            <Pressable accessibilityRole="button" accessibilityLabel={'Edit ' + guest.name} disabled={busy}
              onPress={() => openForm(guest)} style={s.inlineAction}><WorkspaceIcon name="edit" color={theme.colors.accentText} size={18} /><Text style={s.link}>Edit guest</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + guest.name} disabled={busy}
              onPress={() => confirmRemove(guest)} style={s.inlineAction}><WorkspaceIcon name="trash" color={theme.colors.danger} size={18} /><Text style={s.error}>Remove guest</Text></Pressable>
          </MotionReveal> : null}
        </View>;
      }} />}</FloatingBackFrame>
    <Modal visible={formOpen} animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={closeForm}>
      <SafeAreaView style={s.root} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={s.form} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
            <View style={s.formHeader}>
              <Text accessibilityRole="header" style={s.title}>{editing ? 'Edit guest' : 'Add a guest'}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={closeForm} style={s.touch}>
                <Text style={s.link}>Cancel</Text>
              </Pressable>
            </View>
            <Text style={s.label}>Name</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" style={s.input} value={name} onChangeText={setName} maxLength={120}
              accessibilityLabel="Guest name" placeholder="Guest name" placeholderTextColor="#756B60"
              returnKeyType="next" onSubmitEditing={() => emailInput.current?.focus()} />
            <Text style={s.label}>Email (optional)</Text>
            <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" ref={emailInput} style={s.input} value={email} onChangeText={setEmail} maxLength={200}
              accessibilityLabel="Guest email, optional" keyboardType="email-address" autoCapitalize="none"
              autoCorrect={false} placeholder="Email address" placeholderTextColor="#756B60"
              returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} />
            {formError ? <InlineFeedback tone="error">{formError}</InlineFeedback> : null}
            <Pressable accessibilityRole="button" disabled={busy || !name.trim()}
              accessibilityState={{ disabled: busy || !name.trim(), busy }}
              style={[s.primary, (busy || !name.trim()) && s.disabled]}
              onPress={() => void save(editing ? 'PATCH' : 'POST', editing
                ? { guestId: editing, patch: { name: name.trim(), email: email.trim() } }
                : { name: name.trim(), email: email.trim() })}>
              <Text style={s.primaryText}>{busy ? 'Saving…' : 'Save guest'}</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.paper },
  content: { padding: 22, paddingBottom: 40, gap: 14 },
  header: { gap: 10, marginBottom: 4 },
  headerActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  addButton: { backgroundColor: theme.colors.ink, minHeight: 48, borderRadius: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, flexDirection: 'row', gap: 6 },
  title: { fontSize: 31, lineHeight: 36, color: theme.colors.ink, fontFamily: theme.fonts.display, letterSpacing: -1 },
  heading: { fontSize: 19, lineHeight: 24, fontWeight: '600', color: theme.colors.ink, fontFamily: theme.fonts.display },
  muted: { fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 22, color: theme.colors.muted },
  label: { fontFamily: theme.fonts.ui, fontSize: 14, color: theme.colors.ink, fontWeight: '600' },
  status: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontSize: 14, fontWeight: '600' },
  panel: { padding: 16, gap: 5, backgroundColor: theme.colors.surface, borderColor: theme.colors.line, borderWidth: 1, borderRadius: 16 },
  guestRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  guestCopy: { flex: 1, gap: 3 },
  rowAction: { minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' },
  moreButton: { width: 48, height: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 22 },
  expanded: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.line, paddingTop: 10, gap: 4, alignItems: 'flex-start' },
  notice: { padding: 16, gap: 6, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 16 },
  input: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.lineStrong, borderRadius: 12, paddingHorizontal: 14,
    color: theme.colors.ink, backgroundColor: theme.colors.surface, fontFamily: theme.fonts.ui, fontSize: 16 },
  primary: { backgroundColor: theme.colors.ink, minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryText: { color: theme.colors.surface, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  touch: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  inlineAction: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5 },
  link: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '700' },
  error: { color: theme.colors.danger, fontFamily: theme.fonts.ui, fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', alignItems: 'center' },
  form: { padding: 22, gap: 12 },
  formHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
});
