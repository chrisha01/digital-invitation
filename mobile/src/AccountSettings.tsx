import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { ContentSkeleton, MotionMeter } from './WorkspaceMotion';
import DirectionalChevron from './DirectionalChevron';
import { workspaceNavigation, workspaceTheme as theme } from './workspace-theme';
import AccountSecurity from './AccountSecurity';
import LegalLinks from './LegalLinks';
import { BlockedAccounts } from './ModerationActions';
import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiOrigin, ApiError, type User } from './api';

type Settings = { name: string; email: string; timeZone: string; emailVerified: boolean; hasPassword: boolean; googleLinked: boolean };
const fallbackZones = ['UTC', 'Asia/Manila', 'Asia/Singapore', 'Asia/Tokyo', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney'];
function zones() {
  try { return ['UTC', ...Intl.supportedValuesOf('timeZone')]; } catch { return fallbackZones; }
}

export default function AccountSettings({ token, user, onSaved, onSignOut, onExpired, onHelp, onOffer, onWhatsNew, onDirtyChange, onTokenChanged, floatingGuide, onFloatingGuideChange, guidePreferenceReady }: {
  floatingGuide: boolean; onFloatingGuideChange: (value: boolean) => void; guidePreferenceReady: boolean;
  token: string; user: User; onSaved: (name: string) => void; onSignOut: () => void; onExpired: () => void; onHelp?: () => void; onOffer: () => void; onWhatsNew: () => void;
  onDirtyChange: (dirty: boolean) => void; onTokenChanged: (token: string) => Promise<void>;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [name, setName] = useState('');
  const [zone, setZone] = useState('UTC');
  const [zoneOpen, setZoneOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [usage, setUsage] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [usageError, setUsageError] = useState(false);
  const plan = user.plan;
  const [saved, setSaved] = useState(false);
  const [allZones] = useState(zones);
  const [reducedMotion, setReducedMotion] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReducedMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  const request = useCallback(async (change?: { name: string; timeZone: string }) => {
    const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/account', {
      method: change ? 'PATCH' : 'GET',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', ...(change ? { 'Content-Type': 'application/json' } : {}) },
      ...(change ? { body: JSON.stringify(change) } : {}),
    });
    const data = await response.json().catch(() => null) as { settings?: Settings; plan?: User['plan']; usage?: { used: number; limit: number }; error?: string } | null;
    if (!response.ok) throw new ApiError(data?.error || 'Account settings are unavailable.', response.status);
    if (!data?.settings) throw new Error('Gatherly returned an unexpected response.');
    return { settings: data.settings, plan: data.plan, usage: data.usage };
  }, [token]);
  const report = useCallback((problem: unknown) => {
    if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
    setError(problem instanceof Error ? problem.message : 'Could not load account settings.');
  }, [onExpired]);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const result = await request(); const next = result.settings;
      setSettings(next); setName(next.name); setZone(next.timeZone);
      if (result.usage) { setUsage(result.usage.used); setLimit(result.usage.limit); }
      else setUsageError(true);
    }
    catch (problem) { report(problem); }
    finally { setLoading(false); }
  }, [request, report]);
  useEffect(() => {
    let active = true;
    void request().then(result => {
      if (active) {
        const next = result.settings;
        setSettings(next); setName(next.name); setZone(next.timeZone);
        if (result.usage) { setUsage(result.usage.used); setLimit(result.usage.limit); }
        else setUsageError(true);
      }
    }).catch(problem => { if (active) report(problem); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [request, report]);
  async function retryUsage() {
    setUsage(null); setLimit(null); setUsageError(false);
    try {
      const result = await request();
      if (!result.usage) { setUsageError(true); return; }
      setUsage(result.usage.used); setLimit(result.usage.limit);
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      else setUsageError(true);
    }
  }
  async function save() {
    if (!settings || busy || !name.trim()) return;
    setBusy(true); setError(null); setSaved(false);
    try {
      const result = await request({ name: name.trim(), timeZone: zone });
      const next = result.settings;
      setSettings(next); setName(next.name); setZone(next.timeZone); setSaved(true); onSaved(next.name);
    } catch (problem) { report(problem); }
    finally { setBusy(false); }
  }
  const changed = Boolean(settings && (name.trim() !== settings.name || zone !== settings.timeZone));
  useEffect(() => { onDirtyChange(changed); return () => onDirtyChange(false); }, [changed, onDirtyChange]);
  let deviceZone = 'UTC';
  try { deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch {}
  return <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={s.title}>Account</Text>
      {loading ? <ContentSkeleton kind="form" label="Loading account settings" /> : !settings ? <View style={s.panel}>
        <InlineFeedback tone="error">{error || 'Account settings are unavailable.'}</InlineFeedback>
        <Pressable accessibilityRole="button" onPress={() => void load()} style={s.secondary}><Text style={s.link}>Try again</Text></Pressable>
      </View> : <><View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>Profile</Text>
        <Text style={s.label}>Name</Text>
        <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Profile name" value={name} onChangeText={v => { setName(v); setSaved(false); }}
          maxLength={60} editable={Boolean(settings)} style={s.input} />
        <Text style={s.label}>Email</Text><Text style={s.value}>{settings.email}</Text>
      </View>
      <View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>Preferences</Text>
        <Text style={s.label}>Default event time zone</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Time zone, ' + zone} disabled={!settings}
          onPress={() => { setSearch(''); setZoneOpen(true); }} style={s.inputButton}><View style={s.zoneValue}>
            <Text style={s.value}>{zone}</Text><DirectionalChevron direction="right" color={theme.colors.accentText} />
          </View></Pressable>
        <Text style={s.muted}>Used for new invitations.</Text>
        {deviceZone !== zone && allZones.includes(deviceZone) ? <Pressable accessibilityRole="button" style={s.inputButton}
          onPress={() => { setZone(deviceZone); setSaved(false); }}><Text style={s.link}>Use device time zone · {deviceZone}</Text></Pressable> : null}
        <View style={s.zoneValue}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.label}>Floating setup guide</Text>
            <Text style={s.muted}>On this device, keep the guide over the app. Turn off to use Invitations.</Text>
          </View>
          <Switch accessibilityLabel="Floating setup guide" value={floatingGuide} disabled={!guidePreferenceReady}
            onValueChange={onFloatingGuideChange} trackColor={{ true: theme.colors.accentText }} />
        </View>
      </View>
      {(changed || error || saved) ? <View style={s.panel}>
        {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
        {saved ? <InlineFeedback tone="success">Account settings saved.</InlineFeedback> : null}
        {changed ? <>
          {!name.trim() ? <Text style={s.error}>Enter a name before saving.</Text> : null}
          <Pressable accessibilityRole="button" disabled={busy || !name.trim()} onPress={() => void save()}
            style={[s.primary, (busy || !name.trim()) && s.disabled]}>
            <Text style={s.primaryText}>{busy ? 'Saving…' : 'Save settings'}</Text>
          </Pressable>
        </> : null}
      </View> : null}
      <AccountSecurity token={token} settings={settings} onExpired={onExpired} onTokenChanged={onTokenChanged} pendingSettings={changed} /></>}
      <View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>Plan and usage</Text>
        <Text style={s.value}>{plan[0].toUpperCase() + plan.slice(1)} plan</Text>
        {usageError ? <Pressable accessibilityRole="button" onPress={() => void retryUsage()} style={s.secondary}>
          <Text style={s.link}>Retry loading usage</Text></Pressable> : usage === null || limit === null ? <Text style={s.muted}>Loading invitation usage…</Text> : <>
          <Text style={s.muted}>{usage} of {limit} invitation {limit === 1 ? 'slot' : 'slots'} used · {Math.max(0, limit - usage)} left</Text>
          <MotionMeter value={usage} max={limit} />
        </>}
        {plan !== 'suite' ? <Pressable accessibilityRole="button" onPress={onOffer} style={s.secondary}>
          <Text style={s.link}>{Platform.OS === 'ios' ? 'View plan details' : 'View upgrade options'}</Text></Pressable> : null}
      </View>
      <View style={s.panel}>
      <Text accessibilityRole="header" style={s.heading}>Help &amp; updates</Text>
      <Pressable accessibilityRole="button" onPress={onWhatsNew} style={s.secondary}><Text style={s.link}>What’s new</Text></Pressable>
      {onHelp ? <Pressable accessibilityRole="button" onPress={onHelp} style={s.secondary}><Text style={s.link}>Help &amp; FAQ</Text></Pressable> : null}
      </View>
      <View style={s.panel}>
        <Text accessibilityRole="header" style={s.heading}>Privacy &amp; safety</Text>
        <LegalLinks />
        <BlockedAccounts token={token} onExpired={onExpired} />
      </View>
      <Pressable accessibilityRole="button" onPress={() => Alert.alert('Sign out?', 'Your saved session will be removed from this device.', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: onSignOut },
      ])} style={s.signOut}><Text style={s.signOutText}>Sign out</Text></Pressable>
    </ScrollView>
    <Modal visible={zoneOpen} animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={() => setZoneOpen(false)}>
      <SafeAreaView style={s.modal} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.sheet}>
        <Text accessibilityRole="header" style={s.heading}>Choose time zone</Text>
        <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Search time zones" placeholder="Search time zones" value={search} onChangeText={setSearch} style={s.input} />
        <FlatList keyboardShouldPersistTaps="handled" data={Array.from(new Set([zone, ...allZones]))
          .filter(z => z.toLowerCase().includes(search.trim().toLowerCase()))} keyExtractor={z => z}
          ListEmptyComponent={<Text style={s.muted}>No matching time zones.</Text>}
          renderItem={({ item: z }) =>
            <Pressable accessibilityRole="button" accessibilityState={{ selected: z === zone }}
              onPress={() => { setZone(z); setZoneOpen(false); setSaved(false); }} style={s.zoneRow}>
              <Text style={s.value}>{z}{z === zone ? ' ✓' : ''}</Text>
            </Pressable>} />
        <Pressable accessibilityRole="button" onPress={() => setZoneOpen(false)} style={s.secondary}><Text style={s.link}>Cancel</Text></Pressable>
      </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  zoneValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1 }, content: { padding: 22, gap: 16, paddingBottom: workspaceNavigation.contentClearance },
  title: { fontFamily: theme.fonts.display, fontSize: 31, lineHeight: 36, color: theme.colors.ink },
  heading: { fontFamily: theme.fonts.display, fontSize: 19, lineHeight: 24, fontWeight: '600', color: theme.colors.ink },
  panel: { padding: 18, gap: 9, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 16, backgroundColor: theme.colors.surface },
  label: { color: theme.colors.ink, fontFamily: theme.fonts.ui, fontSize: 14, fontWeight: '600' }, value: { color: theme.colors.ink, fontSize: 16 },
  muted: { color: theme.colors.muted, fontFamily: theme.fonts.ui, fontSize: 14 }, input: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.lineStrong, borderRadius: 12, paddingHorizontal: 14, color: theme.colors.ink, backgroundColor: theme.colors.surface },
  inputButton: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.lineStrong, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  primary: { minHeight: 48, backgroundColor: theme.colors.ink, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: theme.colors.surface, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '700' }, disabled: { opacity: .5 },
  secondary: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, link: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '600' },
  signOut: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 4 },
  signOutText: { color: theme.colors.muted, fontFamily: theme.fonts.ui, fontSize: 16, fontWeight: '500' },
  error: { color: theme.colors.danger, fontFamily: theme.fonts.ui, fontSize: 14 }, success: { color: '#315643', fontSize: 14 },
  modal: { flex: 1, backgroundColor: theme.colors.surface },
  sheet: { flex: 1, padding: 18, gap: 10 },
  zoneRow: { minHeight: 48, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.line },
});
