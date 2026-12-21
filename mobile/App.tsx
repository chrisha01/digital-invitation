import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert, BackHandler, FlatList, Keyboard, KeyboardAvoidingView, Linking, Platform,
  RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { usePathname, useRouter } from 'expo-router';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, apiOrigin, ApiError, clearToken, readToken, saveToken, type Invitation, type PublicEvent, type User } from './src/api';
import InvitationEditor from './src/InvitationEditor';
import GuestManager from './src/GuestManager';
import DesignStudio from './src/DesignStudio';
import SeatingPlan from './src/SeatingPlan';
import GatherlyMoments from './src/GatherlyMoments';
import { CardArtwork } from './src/StationeryPreview';
import { designerApi, type Design } from './src/designer-api';
import WorkspaceIcon, { type WorkspaceIconName } from './src/WorkspaceIcon';
import Pressable from './src/IconInteraction';
import FloatingInvitationFrame, { BackDestinationContext } from './src/FloatingInvitationFrame';
import FloatingWorkspaceNav, { type WorkspaceDestination } from './src/FloatingWorkspaceNav';
import InvitationSharing from './src/InvitationSharing';
import CoHostAccess from './src/CoHostAccess';
import AccountSettings from './src/AccountSettings';
import GuestCreation from './src/GuestCreation';
import GoogleSignIn from './src/GoogleSignIn';
import AppleSignIn from './src/AppleSignIn';
import LegalLinks from './src/LegalLinks';
import WorkspaceScreenTransition from './src/WorkspaceScreenTransition';
import PublishingSettings from './src/PublishingSettings';
import EventPageEditor from './src/EventPageEditor';
import HostMessages from './src/HostMessages';
import PublicEventPage from './src/PublicEventPage';
import SignUp from './src/SignUp';
import DesignGallery from './src/DesignGallery';
import { SetupGuide, SetupGuidePrompt, useSetupGuide } from './src/SetupGuide';
import FloatingSetupGuide from './src/FloatingSetupGuide';
import GatherlyMark from './src/GatherlyMark';
import { useFloatingGuidePreference } from './src/useFloatingGuidePreference';
import { useGuideAttention } from './src/useGuideAttention';
import { workspaceNavigation, workspaceTheme } from './src/workspace-theme';
import { eventPagePalette } from './src/event-page-palette';
import PlanOfferSheet, { featureLocked, type PlanFeature } from './src/PlanOfferSheet';
import { PlayBillingProvider } from './src/PlayBillingProvider';
import { ContentSkeleton, DisclosureChevron, ListSkeleton, MotionReveal } from './src/WorkspaceMotion';
import GatherlyLoading from './src/GatherlyLoading';
import WhatsNewModal, { useWhatsNew } from './src/WhatsNew';
import InlineFeedback from './src/InlineFeedback';
import DirectionalChevron from './src/DirectionalChevron';
import { HostNotificationInbox, useHostNotifications, type NotificationAnchor } from './src/HostNotifications';
import FloatingHostNotification from './src/FloatingHostNotification';
import { unregisterHostPush, useHostPush, usePushResponse } from './src/host-push';

type Offer = { feature: PlanFeature | null; plan: User['plan']; coHost?: boolean };

const { ink, muted, paper, surface, line, danger } = workspaceTheme.colors;
const accent = workspaceTheme.colors.accentText, soft = workspaceTheme.colors.paperAlt;
const serif = workspaceTheme.fonts.brand;
const workspaceGutter = 22;
type Tab = 'invitations' | 'designs' | 'explore' | 'account';
type DetailMode = 'details' | 'edit' | 'guests' | 'design' | 'publishing' | 'eventpage' | 'messages' | 'cohosts' | 'seating' | 'moments';
function openWeb(path: string) {
  try {
    void Linking.openURL(apiOrigin() + path).catch(() => Alert.alert('Could not open link', 'Please try again.'));
  } catch { Alert.alert('Could not open link', 'Check your Gatherly connection settings.'); }
}

function dateLabel(value: string | null | undefined, timeZone?: string) {
  if (!value) return 'Date to be added';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date to be added';
  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' };
  try { return date.toLocaleString(undefined, { ...options, ...(timeZone ? { timeZone } : {}) }); }
  catch { return date.toLocaleString(undefined, options); }
}
function message(error: unknown) { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function Button({ children, onPress, disabled = false, secondary = false, compact = false }: {
  children: string; onPress: () => void; disabled?: boolean; secondary?: boolean; compact?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.secondary,
      compact && styles.compactButton, disabled && styles.disabled, pressed && !disabled && styles.pressed]}>
    <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{children}</Text>
  </Pressable>;
}
function Notice({ text }: { text: string | null }) {
  return text ? <InlineFeedback tone="error">{text}</InlineFeedback> : null;
}
function Heading({ eyebrow, title, description }: { eyebrow: string; title: string; description?: string }) {
  return <View style={styles.heading}>
    <Text style={styles.eyebrow}>{eyebrow}</Text>
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    {description ? <Text style={styles.description}>{description}</Text> : null}
  </View>;
}
function SignIn({ onSignedIn, onCreateAccount, onGuestCreate, initialError }: {
  onSignedIn: (token: string, user: User) => void; onCreateAccount: () => void; onGuestCreate: () => void; initialError: string | null;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  async function submit() {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.'); emailInput.current?.focus(); return;
    }
    if (!password) { setError('Enter your password.'); passwordInput.current?.focus(); return; }
    setBusy(true); setError(null);
    try {
      const result = await api.signIn(email.trim(), password);
      await saveToken(result.token);
      setPassword('');
      onSignedIn(result.token, result.user);
    } catch (problem) { setError(message(problem)); }
    finally { setBusy(false); }
  }
  return <View style={styles.signInPanel}>
    <View style={styles.signInHeading}>
      <Text accessibilityRole="header" style={styles.title}>Sign in</Text>
      <Text style={styles.description}>Manage your invitations and replies.</Text>
    </View>
    <View style={styles.signInForm}>
      <View style={styles.authField}>
      <Text style={styles.label}>Email address</Text>
      <TextInput ref={emailInput} selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Email address" style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none"
        autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress"
        placeholder="you@example.com" placeholderTextColor={muted} returnKeyType="next"
        onSubmitEditing={() => passwordInput.current?.focus()} />
      </View>
      <View style={styles.authField}>
        <Text style={styles.label}>Password</Text>
        <View style={styles.passwordRow}>
          <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" ref={passwordInput} accessibilityLabel="Password" style={styles.passwordInput} value={password} onChangeText={setPassword} secureTextEntry={!showPassword}
            autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password"
            placeholder="Your password" placeholderTextColor={muted} returnKeyType="go" onSubmitEditing={() => void submit()} />
          <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            onPress={() => setShowPassword(value => !value)} style={styles.passwordToggle}>
            <Text style={styles.authActionText}>{showPassword ? 'Hide' : 'Show'}</Text>
          </Pressable>
        </View>
        <Pressable accessibilityRole="link" onPress={() => openWeb('/reset')} style={styles.authHelp}>
          <Text style={styles.authActionText}>{Platform.OS === 'ios' ? 'Forgot or set password?' : 'Forgot password?'}</Text>
        </Pressable>
      </View>
      <Notice text={error || initialError} />
      <Button onPress={() => void submit()} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      <>
        <View style={styles.authDivider} accessible accessibilityLabel="Or continue with Google">
          <View style={styles.dividerLine} /><Text style={styles.dividerText}>or</Text><View style={styles.dividerLine} />
        </View>
        <AppleSignIn onSignedIn={onSignedIn} />
        <GoogleSignIn onSignedIn={onSignedIn} />
      </>
    </View>
    <View style={styles.authLinks}>
      <View style={styles.authSwitch}>
        <Text style={styles.description}>New to Gatherly?</Text>
        <Pressable accessibilityRole="button" onPress={onCreateAccount} style={styles.authLink}><Text style={styles.authActionText}>Create an account</Text></Pressable>
      </View>
      <Pressable accessibilityRole="button" onPress={onGuestCreate} style={styles.authLink}>
        <Text style={styles.authActionText}>Create without an account</Text>
      </Pressable>
    </View>
    <LegalLinks centered />
  </View>;
}
function InvitationCard({ item, design, onPress }: { item: Invitation; design?: Design; onPress: () => void }) {
  const date = item.startsAt ? new Date(item.startsAt) : null;
  const formatPart = (options: Intl.DateTimeFormatOptions) => {
    if (!date || Number.isNaN(date.getTime())) return '';
    try { return date.toLocaleString(undefined, { ...options, timeZone: item.timeZone }); }
    catch { return date.toLocaleString(undefined, options); }
  };
  const artwork = design ? { ...design.card, layers: (design.layers ?? design.card.layers ?? []).map(layer => {
    const values: Record<string, string> = {
      Hosts: item.host || item.title || 'Untitled invitation', Occasion: item.occasion || item.title || '',
      Date: formatPart({ month: 'short', day: 'numeric' }), Time: formatPart({ hour: 'numeric', minute: '2-digit' }),
      Venue: item.location || '',
    };
    return { ...layer, text: values[layer.name] ?? layer.text };
  }) } : null;
  const draft = !item.startsAt && !item.guestCount;
  const status = draft ? 'Draft' : !date || Number.isNaN(date.getTime()) ? 'Date not set' : date.getTime() < Date.now() ? 'Past' : 'Upcoming';
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.title}`} onPress={onPress}
    style={({ pressed }) => [styles.card, styles.cardRow, pressed && styles.pressed]}>
    {artwork ? <View importantForAccessibility="no-hide-descendants"><CardArtwork card={artwork} width={72} designSlug={design?.slug} /></View>
      : <View style={styles.paperMark}><View style={styles.paperArch} /><View style={styles.paperLine} /><View style={styles.paperLineShort} /></View>}
    <View style={styles.cardCopy}>
      <Text style={styles.cardStatus}>{status}</Text>
      <Text style={styles.cardTitle} numberOfLines={2}>{item.title || 'Untitled invitation'}</Text>
      {!draft ? <Text style={styles.meta}>{dateLabel(item.startsAt, item.timeZone)}</Text> : null}
      {item.location ? <Text style={styles.meta} numberOfLines={1}>{item.location}</Text> : null}
      {item.role === 'co-host' ? <Text style={styles.role}>{`Co-host${item.ownerName ? ' · Owner: ' + item.ownerName : ''}`}</Text> : null}
      <Text style={styles.role}>{item.guestCount ? `${item.guestCount} ${item.guestCount === 1 ? 'guest' : 'guests'}${item.yesCount !== undefined ? ' · ' + item.yesCount + ' attending' : ''}` : 'No guests yet'}</Text>
      {draft ? <Text style={styles.link}>Continue draft</Text> : null}
    </View>
    <DirectionalChevron direction="right" color={muted} />
  </Pressable>;
}
function Invitations({ token, plan, onOffer, onOpen, onCreate, onExpired, scrollOffset, cache, guidePrompt, onGuide, onDismissGuide }: {
  token: string; onOpen: (id: string) => void; onCreate: () => void; onExpired: () => void;
  guidePrompt?: boolean; onGuide?: () => void; onDismissGuide?: () => void;
  plan: User['plan']; onOffer: () => void;
  scrollOffset: { current: number };
  cache: { current: { token: string; items: Invitation[] } | null };
}) {
  const [items, setItems] = useState<Invitation[]>(() => cache.current?.token === token ? cache.current.items : []);
  const [loading, setLoading] = useState(() => cache.current?.token !== token);
  const [error, setError] = useState<string | null>(null);
  const [designs, setDesigns] = useState<Record<string, Design>>({});
  const atLimit = !loading && !error && items.filter(item => item.role === 'owner').length >= { note: 1, letter: 3, suite: 10 }[plan];
  const rows = useMemo(() => {
    type Row = { key: string; kind: 'owner' | 'group'; label: string } | { key: string; kind: 'item'; item: Invitation };
    const result: Row[] = [];
    const now = Date.now();
    for (const role of ['owner', 'co-host'] as const) {
      const owned = items.filter(item => item.role === role);
      if (!owned.length) continue;
      result.push({ key: role, kind: 'owner', label: role === 'owner' ? 'Created by you' : 'Co-hosted invitations' });
      const period = (item: Invitation) => {
        const time = item.startsAt ? Date.parse(item.startsAt) : NaN;
        return Number.isFinite(time) ? time >= now ? 'Upcoming' : 'Past' : item.guestCount ? 'Date not set' : 'Drafts';
      };
      for (const label of ['Upcoming', 'Drafts', 'Date not set', 'Past']) {
        const group = owned.filter(item => period(item) === label).sort((a, b) => {
          const at = Date.parse(a.startsAt || a.updatedAt || '') || 0;
          const bt = Date.parse(b.startsAt || b.updatedAt || '') || 0;
          return label === 'Upcoming' ? at - bt : bt - at;
        });
        if (!group.length) continue;
        result.push({ key: role + label, kind: 'group', label });
        group.forEach(item => result.push({ key: item.id, kind: 'item', item }));
      }
    }
    return result;
  }, [items]);
  const list = useRef<FlatList<(typeof rows)[number]>>(null);
  const restorePending = useRef(scrollOffset.current > 0);
  function restoreScroll() {
    if (!restorePending.current || loading || !rows.length) return;
    const offset = scrollOffset.current;
    requestAnimationFrame(() => {
      list.current?.scrollToOffset({ offset, animated: false });
      restorePending.current = false;
    });
  }
  useEffect(() => {
    const controller = new AbortController();
    designerApi.catalog(token, controller.signal).then(({ designs: catalog }) => {
      setDesigns(Object.fromEntries(catalog.map(design => [design.slug, design])));
    }).catch(() => { /* The list remains available without artwork. */ });
    return () => controller.abort();
  }, [token]);
  const load = useCallback(async () => {
    try {
      const next = (await api.invitations(token)).invitations;
      cache.current = { token, items: next }; setItems(next); setError(null);
    }
    catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      else setError(message(problem));
    } finally { setLoading(false); }
  }, [token, onExpired, cache]);
  useEffect(() => {
    const controller = new AbortController();
    api.invitations(token, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        cache.current = { token, items: result.invitations }; setItems(result.invitations); setError(null);
      }
    }).catch(problem => {
      if (controller.signal.aborted) return;
      if (problem instanceof ApiError && problem.status === 401) onExpired(); else setError(message(problem));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token, onExpired, cache]);
  return <FlatList ref={list} data={rows} keyExtractor={row => row.key} contentContainerStyle={styles.content}
    onContentSizeChange={restoreScroll} scrollEventThrottle={16}
    onScroll={event => { if (!restorePending.current) scrollOffset.current = event.nativeEvent.contentOffset.y; }}
    refreshControl={<RefreshControl refreshing={loading && items.length > 0} onRefresh={() => { setLoading(true); void load(); }} tintColor={accent} />}
    ListHeaderComponent={<View style={styles.stack}>
      <Text accessibilityRole="header" style={styles.title}>Your invitations</Text>
      <View style={styles.startButton}>{atLimit ? <Pressable accessibilityRole="button" accessibilityLabel="Invitation limit reached. View plan options"
        onPress={onOffer} style={styles.lockBadge}><WorkspaceIcon name="lock" color={accent} size={16} />
        <Text style={styles.lockText}>Invitation limit · View plans</Text></Pressable> : <Button onPress={onCreate}>New invitation</Button>}</View>
      {guidePrompt && onGuide && onDismissGuide ? <SetupGuidePrompt onStart={onGuide} onDismiss={onDismissGuide} /> : null}
      {loading && !items.length ? <ListSkeleton kind="invitations" /> : null}
      <Notice text={error} />
      {error ? <Button secondary onPress={() => void load()}>Try again</Button> : null}
    </View>}
    ListEmptyComponent={!loading && !error ? <View style={styles.empty}>
      <Text style={styles.cardTitle}>No invitations yet</Text>
      <Text style={styles.description}>Create your first invitation to see it here.</Text>
    </View> : undefined}
    renderItem={({ item: row }) => row.kind === 'item'
      ? <InvitationCard item={row.item} design={designs[row.item.designSlug || '']} onPress={() => onOpen(row.item.id)} />
      : row.kind === 'owner' ? <Text accessibilityRole="header" style={styles.sectionTitle}>{row.label}</Text>
      : <Text style={styles.groupLabel}>{row.label}</Text>}
  />;
}
function InvitationDetail({ id, token, onBack, onExpired, userPlan, onOffer, initialTool }: {
  id: string; token: string; onBack: () => void; onExpired: () => void; userPlan: User['plan']; onOffer: (offer: Offer) => void;
  initialTool?: DetailMode;
}) {
  const [item, setItem] = useState<Invitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<DetailMode>('details');
  const toolHistory = useRef<DetailMode[]>([]);
  const pendingTool = useRef(initialTool);
  useEffect(() => {
    if (!item || !pendingTool.current || pendingTool.current === 'details') return;
    toolHistory.current.push('details');
    setMode(pendingTool.current);
    pendingTool.current = undefined;
  }, [item]);
  function openTool(next: DetailMode) {
    if (next === mode) return;
    toolHistory.current.push(mode);
    setMode(next);
  }
  const [expanded, setExpanded] = useState<'create' | 'guests' | 'tools' | null>('create');
  const eventPlan = item?.role === 'co-host' ? item.plan ?? 'note' : userPlan;
  const tool = (feature: PlanFeature, destination: 'eventpage' | 'publishing' | 'seating' | 'moments') => {
    const locked = featureLocked(eventPlan, feature);
    return { locked, onPress: () => locked
      ? onOffer({ feature, plan: eventPlan, coHost: item?.role === 'co-host' }) : openTool(destination) };
  };
  const load = useCallback(async () => {
    try { setItem((await api.invitation(id, token)).invitation); setError(null); }
    catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      else setError(message(problem));
    } finally { setLoading(false); }
  }, [id, token, onExpired]);
  const backToPrevious = useCallback(() => {
    const previous = toolHistory.current.pop() ?? 'details';
    setMode(previous);
    if (previous === 'details') void load();
  }, [load]);
  useEffect(() => {
    if (mode !== 'guests' && mode !== 'cohosts') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { backToPrevious(); return true; });
    return () => listener.remove();
  }, [mode, backToPrevious]);
  useEffect(() => {
    const controller = new AbortController();
    api.invitation(id, token, controller.signal).then(result => {
      if (!controller.signal.aborted) { setItem(result.invitation); setError(null); }
    }).catch(problem => {
      if (controller.signal.aborted) return;
      if (problem instanceof ApiError && problem.status === 401) onExpired(); else setError(message(problem));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, token, onExpired]);
  function renderTool() {
  if (item && mode === 'edit') return <InvitationEditor key={item.id} invitation={item} token={token}
    onCancel={backToPrevious} onExpired={onExpired}
    onSaved={updated => { setItem(updated); backToPrevious(); }} />;
  if (mode === 'guests') return <GuestManager id={id} token={token}
    guestLimit={eventPlan === 'note' ? 20 : eventPlan === 'letter' ? 80 : Number.POSITIVE_INFINITY}
    onGuestLimit={() => onOffer({ feature: 'More guests', plan: eventPlan, coHost: item?.role === 'co-host' })}
    onBack={backToPrevious} onExpired={onExpired} />;
  if (mode === 'design') return <DesignStudio id={id} token={token}
    onBack={backToPrevious} onExpired={onExpired} />;
  if (mode === 'publishing') return <PublishingSettings id={id} token={token} onEditPage={() => openTool('eventpage')}
    onBack={backToPrevious} onExpired={onExpired} />;
  if (mode === 'eventpage') return <EventPageEditor id={id} token={token} onGuests={() => openTool('guests')}
    onBack={backToPrevious} onExpired={onExpired} />;
  if (mode === 'messages') return <HostMessages id={id} token={token}
    onBack={backToPrevious} onExpired={onExpired} />;
  if (mode === 'cohosts') return <CoHostAccess id={id} token={token}
    onBack={backToPrevious} onExpired={onExpired} />;
  if (mode === 'seating') return <SeatingPlan id={id} token={token}
    onBack={backToPrevious} onExpired={onExpired} />;
  if (mode === 'moments') return <GatherlyMoments id={id} token={token}
    onBack={backToPrevious} onExpired={onExpired} />;
  return null;
  }
  return <View style={styles.body}>
  <View style={styles.body} pointerEvents={mode === 'details' ? 'auto' : 'none'}
    accessibilityElementsHidden={mode !== 'details'} importantForAccessibility={mode !== 'details' ? 'no-hide-descendants' : 'auto'}>
  <FloatingInvitationFrame onBack={onBack} contentStyle={styles.content}>
    {loading && !item ? <ContentSkeleton kind="panel" label="Loading invitation details" /> : null}
    <Notice text={error} />
    {error ? <Button secondary onPress={() => void load()}>Try again</Button> : null}
    {item ? <>
      <Heading eyebrow="Invitation details" title={item.title || 'Untitled invitation'} />
      <View style={styles.eventSummary}>
        <View style={styles.summaryLine}><WorkspaceIcon name="calendar" color={muted} size={17} /><Text style={styles.meta}>{dateLabel(item.startsAt, item.timeZone)}</Text></View>
        {item.location ? <View style={styles.summaryLine}><WorkspaceIcon name="pin" color={muted} size={17} /><Text style={[styles.meta, styles.cardCopy]}>{item.location}</Text></View> : null}
        <Text style={styles.meta}>{item.guestCount ?? 0} guests{item.role === 'co-host' ? ' · Co-host' : ''}</Text>
      </View>
      <InvitationSharing id={id} token={token} visibility={item.visibility} onManageGuests={() => openTool('guests')}
        onEdit={() => openTool('edit')} onExpired={onExpired} />
      <Text accessibilityRole="header" style={styles.sectionTitle}>Manage event</Text>
      <View style={styles.toolPanel}>
        <ToolDisclosure icon="edit" title="Create & edit" detail="Details, stationery and Event Page" expanded={expanded === 'create'}
          onPress={() => setExpanded(expanded === 'create' ? null : 'create')}>
          <ToolRow icon="sliders" title="Event details" onPress={() => openTool('edit')} />
          <ToolRow icon="designs" title="Card & envelope" onPress={() => openTool('design')} />
          <ToolRow icon="calendar" title="Event Page editor" {...tool('Event Pages', 'eventpage')} />
        </ToolDisclosure>
        <ToolDisclosure icon="users" title="Guests & access" detail="Guest list, emails and co-hosts" expanded={expanded === 'guests'}
          onPress={() => setExpanded(expanded === 'guests' ? null : 'guests')}>
          <ToolRow icon="users" title="Guest list & check-in" onPress={() => openTool('guests')} />
          <ToolRow icon="sliders" title="Co-hosts & access" onPress={() => openTool('cohosts')} />
          <ToolRow icon="mail" title="Guest emails" onPress={() => openTool('messages')} />
        </ToolDisclosure>
        <ToolDisclosure icon="layers" title="Event tools" detail="Publishing, seating and Moments" expanded={expanded === 'tools'}
          onPress={() => setExpanded(expanded === 'tools' ? null : 'tools')}>
          {item.role === 'owner' ? <ToolRow icon="lock" title="Event Page publishing" {...tool('Event Pages', 'publishing')} /> : null}
          <ToolRow icon="layers" title="Seating plan" {...tool('Seating plan', 'seating')} />
          <ToolRow icon="camera" title="Gatherly Moments" {...tool('Gatherly Moments', 'moments')} />
        </ToolDisclosure>
      </View>
    </> : null}
  </FloatingInvitationFrame>
  </View>
  {mode !== 'details' ? <View style={styles.toolOverlay}>
    <BackDestinationContext.Provider value={toolHistory.current.at(-1) === 'eventpage' ? 'Event Page'
      : toolHistory.current.at(-1) === 'publishing' ? 'Publishing' : 'Invitation'}>
      {renderTool()}
    </BackDestinationContext.Provider>
  </View> : null}
  </View>;
}
function ToolRow({ icon, title, detail, onPress, locked }: { icon: WorkspaceIconName; title: string; detail?: string; locked?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={locked ? `${title}, locked. View plan options` : title}
    onPress={onPress} style={({ pressed }) => [styles.toolRow, pressed && styles.pressed]}>
    <WorkspaceIcon name={icon} color={accent} size={22} />
    <View style={styles.cardCopy}><Text style={styles.toolTitle}>{title}</Text>{detail ? <Text style={styles.meta}>{detail}</Text> : null}</View>
    {locked ? <View style={styles.lockBadge}><WorkspaceIcon name="lock" color={accent} size={14} /><Text style={styles.lockText}>Locked</Text></View>
      : <DirectionalChevron direction="right" color={muted} />}
  </Pressable>;
}
function ToolDisclosure({ icon, title, detail, expanded, onPress, children }: {
  icon: WorkspaceIconName; title: string; detail: string; expanded: boolean; onPress: () => void; children: React.ReactNode;
}) {
  return <View>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress}
      style={({ pressed }) => [styles.toolRow, pressed && styles.pressed]}>
      <WorkspaceIcon name={icon} color={accent} size={22} />
      <View style={styles.cardCopy}><Text style={styles.toolTitle}>{title}</Text><Text style={styles.meta}>{detail}</Text></View>
      <DisclosureChevron expanded={expanded} />
    </Pressable>
    {expanded ? <MotionReveal style={styles.disclosureContent}>{children}</MotionReveal> : null}
  </View>;
}
function Explore({ onOpen, token }: { onOpen: (id: string) => void; token: string | null }) {
  const [city, setCity] = useState('');
  const [filter, setFilter] = useState('');
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.explore(filter, 0, controller.signal, token).then(result => {
      setEvents(result.events); setMore(result.hasMore); setError(null);
    }).catch(problem => { if (!controller.signal.aborted) setError(message(problem)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filter, revision, token]);
  function searchEvents(next: string) {
    Keyboard.dismiss();
    setLoading(true); setError(null); setEvents([]); setMore(false);
    if (next === filter) setRevision(v => v + 1); else setFilter(next);
  }
  async function loadMore() {
    if (loading) return;
    setLoading(true); setError(null);
    try {
      const result = await api.explore(filter, events.length, undefined, token);
      setEvents(previous => [...previous, ...result.events]); setMore(result.hasMore);
    } catch (problem) { setError(message(problem)); }
    finally { setLoading(false); }
  }
  return <FlatList data={events} keyExtractor={event => event.id} contentContainerStyle={styles.content}
    keyboardShouldPersistTaps="handled"
    ListHeaderComponent={<View style={styles.stack}>
      <Heading eyebrow="Discover" title="Explore events" description="Browse public Event Pages from the Gatherly community." />
      <View style={styles.search}>
      <Text style={styles.label}>City or area</Text>
      <View style={styles.searchRow}>
      <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="City or area" style={[styles.input, styles.searchInput]} value={city} onChangeText={setCity} placeholder="All cities"
        placeholderTextColor={muted} returnKeyType="search" onSubmitEditing={() => {
          searchEvents(city.trim());
        }} />
      <Pressable accessibilityRole="button" onPress={() => searchEvents(city.trim())} style={styles.searchButton}>
        <Text style={styles.secondaryText}>Search</Text>
      </Pressable>
      </View>
      {filter ? <Button secondary onPress={() => { setCity(''); searchEvents(''); }}>Show all cities</Button> : null}
      </View>
      <Notice text={error} />
      {error ? <Button secondary onPress={() => searchEvents(filter)}>Refresh events</Button> : null}
      {loading && !events.length ? <ContentSkeleton kind="panel" label="Loading public events" /> : null}
    </View>}
    ListEmptyComponent={!loading && !error ? <View style={styles.empty}>
      <Text style={styles.cardTitle}>No public events found</Text>
      <Text style={styles.description}>Try another city or clear the search to browse all events.</Text>
    </View> : undefined}
    renderItem={({ item: event }) => {
      const palette = eventPagePalette(event.background);
      return <Pressable accessibilityRole="link"
      onPress={() => onOpen(event.id)} style={({ pressed }) => [styles.card,
        { backgroundColor: palette.surface, borderColor: palette.line, borderLeftWidth: 5, borderLeftColor: palette.accent }, pressed && styles.pressed]}>
      {event.host ? <Text style={[styles.eyebrow, { color: palette.muted }]}>Hosted by {event.host}</Text> : null}
      <Text style={[styles.cardTitle, { color: palette.ink }]}>{event.title}</Text>
      <Text style={[styles.meta, { color: palette.muted }]}>{dateLabel(event.startsAt)}</Text>
      {event.area ? <Text style={[styles.meta, { color: palette.muted }]}>{event.area}</Text> : null}
      <View style={styles.summaryLine}><Text style={[styles.link, { color: palette.ink }]}>View Event Page</Text>
        <DirectionalChevron direction="right" color={palette.ink} size={16} /></View>
    </Pressable>;
    }}
    ListFooterComponent={more ? <Button secondary disabled={loading} onPress={() => void loadMore()}>Load more</Button> : undefined}
  />;
}

function Workspace() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const tab: Tab = pathname === '/explore' ? 'explore' : pathname === '/designs' ? 'designs' : pathname === '/account' ? 'account' : 'invitations';
  const selected = pathname.startsWith('/invitation/') ? pathname.slice('/invitation/'.length) : null;
  const creating = pathname === '/create';
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const notifications = useHostNotifications(token);
  const push = useHostPush(token, user?.id);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationBell = useRef<ComponentRef<typeof View>>(null);
  const [notificationAnchor, setNotificationAnchor] = useState<NotificationAnchor | null>(null);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [signingUp, setSigningUp] = useState(false);
  const [publicEvent, setPublicEvent] = useState<string | null>(null);
  const [draftDesign, setDraftDesign] = useState<string | undefined>();
  const [guideTarget, setGuideTarget] = useState<{ id: string; tool?: DetailMode } | null>(null);
  const invitationScroll = useRef(0);
  const accountDirty = useRef(false);
  const markAccountDirty = useCallback((dirty: boolean) => { accountDirty.current = dirty; }, []);
  const confirmAccountLeave = useCallback((leave: () => void) => {
    if (!accountDirty.current) { leave(); return; }
    Alert.alert('Discard unsaved changes?', 'Your profile or time zone changes have not been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { accountDirty.current = false; leave(); } },
    ]);
  }, []);
  const openPush = useCallback((id: string, notificationId: string) => {
    const open = () => {
      void notifications.markRead({ id: notificationId });
      setNotificationsOpen(false);
      setGuideTarget({ id, tool: 'guests' });
      router.push({ pathname: '/invitation/[id]', params: { id } });
    };
    if (accountDirty.current) confirmAccountLeave(open);
    else if (selected || creating) {
      Alert.alert('Open guest response?', 'Your current screen may have unsaved changes.', [
        { text: 'Stay here', style: 'cancel' },
        { text: 'Open response', onPress: open },
      ]);
    } else open();
  }, [notifications.markRead, router, confirmAccountLeave, selected, creating]);
  usePushResponse(openPush, user?.id);
  const updateMobileToken = useCallback(async (next: string) => {
    try { await saveToken(next); setToken(next); }
    catch { setToken(next); setNotice('Your updated session could not be saved on this device. Sign in again next time.'); }
  }, []);
  useEffect(() => {
    if (tab !== 'account') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!accountDirty.current) return false;
      confirmAccountLeave(() => router.replace('/')); return true;
    });
    return () => listener.remove();
  }, [tab, router, confirmAccountLeave]);
  const invitationCache = useRef<{ token: string; items: Invitation[] } | null>(null);
  const guide = useSetupGuide(user?.id);
  const [guideLaunchPoint, setGuideLaunchPoint] = useState<{ x: number; y: number } | null>(null);
  const floatingGuide = useFloatingGuidePreference();
  const guideAttention = useGuideAttention(token, floatingGuide.ready && floatingGuide.enabled, pathname, guide.open, guide.progress?.sharedIds);
  const whatsNew = useWhatsNew(user?.id, Boolean(token && !selected && !creating && !publicEvent && !signingUp && !guide.open && !offer && !notificationsOpen && tab === 'invitations'));
  useEffect(() => {
    if (!publicEvent) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { setPublicEvent(null); return true; });
    return () => listener.remove();
  }, [publicEvent]);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const saved = await readToken();
        if (!saved) return;
        const result = await api.session(saved);
        if (active) { setToken(saved); setUser(result.user); }
      } catch (problem) {
        if (problem instanceof ApiError && problem.status === 401) {
          await clearToken().catch(() => undefined);
          if (active) setNotice('Your session expired. Sign in again.');
        } else if (active) { setNotice(message(problem)); setRestoreFailed(true); }
      } finally { if (active) setRestoring(false); }
    })();
    return () => { active = false; };
  }, [restoreAttempt]);
  const signOut = useCallback(() => {
    if (token) void unregisterHostPush();
    setNotificationsOpen(false);
    setGuideTarget(null);
    invitationScroll.current = 0;
    invitationCache.current = null;
    setToken(null); setUser(null); router.replace('/');
    void clearToken().catch(() => setNotice('Could not remove the saved session from this device.'));
  }, [router, token]);
  const expired = useCallback(() => {
    signOut();
    setNotice('Your session expired. Sign in again.');
  }, [signOut]);
  function signedIn(nextToken: string, nextUser: User) {
    setSigningUp(false); setToken(nextToken); setUser(nextUser); setNotice(null); router.replace('/');
  }
  const showNavigation = !selected && !creating && !signingUp && !publicEvent && !restoring && !restoreFailed;
  function navigate(destination: WorkspaceDestination) {
    if (tab === 'account' && destination !== 'account' && accountDirty.current) {
      confirmAccountLeave(() => goTo(destination)); return;
    }
    goTo(destination);
  }
  function goTo(destination: WorkspaceDestination) {
    setGuideTarget(null);
    setNotice(null);
    router.replace(destination === 'invitations' ? '/' : destination === 'designs' ? '/designs'
      : destination === 'explore' ? '/explore' : '/account');
  }
  if (restoring) return <View style={styles.root}><StatusBar style="dark" /><GatherlyLoading /></View>;
  return <PlayBillingProvider token={token ?? ''} onConfirmed={interactive => {
    if (!token) return;
    void api.session(token).then(result => {
      setUser(previous => previous ? { ...previous, plan: result.user.plan } : previous);
      if (interactive) { setOffer(null); Alert.alert('Plan updated', 'Your account is ready to use the new plan.'); }
    }).catch(() => {});
  }}><SafeAreaView style={styles.root} edges={['top', 'left', 'right', 'bottom']}>
    <StatusBar style="dark" />
    {!selected && !creating && !publicEvent && !signingUp && !restoring ? <View style={[styles.brandBar, width < 380 && styles.compactHeader]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Gatherly invitations" onPress={() => navigate('invitations')} style={styles.brandHome}>
        <GatherlyMark />
        <Text style={[styles.brandName, width < 380 && styles.compactBrand]}>Gatherly</Text>
      </Pressable>
      <View style={styles.headerActions}>
        {token && floatingGuide.ready && !floatingGuide.enabled && guide.progress ? <Pressable accessibilityRole="button"
          onPress={guide.show} style={styles.guideLink}><Text style={styles.guideLinkText}>Setup guide</Text></Pressable> : null}
        {token && <View ref={notificationBell} collapsable={false}><Pressable accessibilityRole="button"
          accessibilityLabel={notifications.unreadCount ? `Notifications, ${notifications.unreadCount} unread` : 'Notifications'}
          accessibilityState={{ expanded: notificationsOpen }}
          onPress={() => {
            notificationBell.current?.measureInWindow((x, y, width, height) => {
              setNotificationAnchor({ x, y, width, height });
              setNotificationsOpen(true);
            });
          }} style={styles.whatsNewButton}>
          <WorkspaceIcon name="bell" color={accent} size={23} />
          {notifications.unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
        </Pressable></View>}
        {(token || tab === 'explore') && <Pressable accessibilityRole="button" accessibilityLabel={whatsNew.unread ? 'What’s new, unread updates' : 'What’s new'}
          onPress={whatsNew.show} style={styles.whatsNewButton}>
          <WorkspaceIcon name="sparkles" color={accent} size={22} />
          {whatsNew.unread ? <View style={styles.unreadDot} /> : null}
        </Pressable>}
      </View>
    </View> : null}
    <WorkspaceScreenTransition screen={creating ? 'create' : selected ? 'invitation:' + selected : publicEvent ? 'public:' + publicEvent : signingUp ? 'signup' : tab}>
      {restoreFailed ? (
        <ScrollView contentContainerStyle={styles.content}>
          <Heading eyebrow="Workspace" title="Reconnect to Gatherly" description="Your saved sign-in is still on this device." />
          <Notice text={notice} />
          <Button onPress={() => { setNotice(null); setRestoreFailed(false); setRestoring(true); setRestoreAttempt(n => n + 1); }}>Try again</Button>
          <Button secondary onPress={() => { setRestoreFailed(false); setNotice(null); signOut(); }}>Sign in again</Button>
        </ScrollView>
      ) : creating && !token ? <GuestCreation design={draftDesign} onSignedIn={signedIn}
        onClose={() => { setDraftDesign(undefined); router.replace('/'); }} /> :
      creating && token ? <InvitationEditor token={token} design={draftDesign} onExpired={expired}
        onCancel={() => { const fromGallery = Boolean(draftDesign); setDraftDesign(undefined); router.replace(fromGallery ? '/designs' : '/'); }}
        onSaved={invitation => { setDraftDesign(undefined); router.replace({ pathname: '/invitation/[id]', params: { id: invitation.id } }); }} /> :
      selected && token ? (
        <InvitationDetail key={selected} id={selected} token={token} userPlan={user?.plan ?? 'note'} onOffer={setOffer}
          initialTool={guideTarget?.id === selected ? guideTarget.tool : undefined}
          onBack={() => { setGuideTarget(null); router.replace('/'); }} onExpired={expired} />
      ) : signingUp && !token ? <SignUp onBack={() => setSigningUp(false)} onSignedIn={signedIn} /> :
      tab === 'explore' ? <>
        <View style={[styles.body, publicEvent && styles.hidden]}><Explore onOpen={setPublicEvent} token={token} /></View>
        {publicEvent ? <PublicEventPage key={publicEvent} id={publicEvent} token={token} onBack={() => setPublicEvent(null)}
          onSignIn={() => { setPublicEvent(null); router.replace('/'); }} /> : null}
      </> : !user || !token ? (
        <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <SignIn onSignedIn={signedIn} onCreateAccount={() => setSigningUp(true)}
            onGuestCreate={() => { setDraftDesign(undefined); router.push('/create'); }} initialError={notice} />
        </ScrollView>
        </KeyboardAvoidingView>
      ) : tab === 'account' ? (
        <AccountSettings token={token} user={user} onOffer={() => setOffer({ feature: null, plan: user.plan })} onWhatsNew={whatsNew.show}
          floatingGuide={floatingGuide.enabled} guidePreferenceReady={floatingGuide.ready && !floatingGuide.saving}
          onFloatingGuideChange={value => { void floatingGuide.change(value).then(saved => { if (saved && guide.open) guide.close(); }); }}
          onDirtyChange={markAccountDirty} onTokenChanged={updateMobileToken}
          onSaved={name => setUser(previous => previous ? { ...previous, name } : previous)}
          onSignOut={() => confirmAccountLeave(signOut)} onExpired={expired} onHelp={() => openWeb('/#faq')} />
      ) : tab === 'designs' ? <DesignGallery token={token} onExpired={expired} onStart={slug => {
        setDraftDesign(slug); router.push('/create');
      }} /> : <Invitations token={token} plan={user.plan} scrollOffset={invitationScroll} cache={invitationCache}
        onOffer={() => setOffer({ feature: 'More invitations', plan: user.plan })}
        guidePrompt={Boolean(floatingGuide.ready && !floatingGuide.enabled && guide.progress && !guide.progress.dismissed)}
        onGuide={guide.show} onDismissGuide={guide.dismiss}
        onCreate={() => { setDraftDesign(undefined); router.push('/create'); }}
        onOpen={id => router.push({ pathname: '/invitation/[id]', params: { id } })} onExpired={expired} />}
    </WorkspaceScreenTransition>
    {showNavigation ? <FloatingWorkspaceNav active={token ? tab : tab === 'explore' ? 'explore' : 'invitations'}
      onNavigate={navigate} signedIn={Boolean(token)} /> : null}
    {token && floatingGuide.ready && floatingGuide.enabled && guide.progress ? <FloatingSetupGuide
      onOpen={point => { setGuideLaunchPoint(point); guide.show(); }} remaining={guideAttention}
      visible={!guide.open && !whatsNew.visible && !offer && !restoreFailed && !notificationsOpen} /> : null}
    {token && <HostNotificationInbox visible={notificationsOpen} anchor={notificationAnchor} inbox={notifications} push={push}
      onClose={() => setNotificationsOpen(false)} onOpen={item => {
        const open = () => {
          const id = item.invitationId;
          if (!item.readAt) void notifications.markRead({ id: item.id });
          setNotificationsOpen(false);
          setGuideTarget({ id, tool: 'guests' });
          router.push({ pathname: '/invitation/[id]', params: { id } });
        };
        if (tab === 'account') confirmAccountLeave(open); else open();
      }} />}
    {token && user && <FloatingHostNotification key={user.id}
      notifications={notifications.notifications} loaded={notifications.loaded}
      visible={!notificationsOpen && !guide.open && !whatsNew.visible && !offer && !restoreFailed && !publicEvent}
      onOpen={openPush} />}
    <WhatsNewModal visible={whatsNew.visible}
      onClose={whatsNew.close} />
    <SetupGuide key={(user?.id ?? 'signed-out') + (floatingGuide.enabled ? ':floating' : ':page')}
      visible={guide.open} floating={floatingGuide.enabled} launchPoint={guideLaunchPoint} step={guide.progress?.step ?? 0} token={token}
      sharedIds={guide.progress?.sharedIds ?? []} onMarkShared={guide.markShared}
      onClose={guide.close} onStep={guide.go} onFinish={guide.finish}
      onBrowseDesigns={() => navigate('designs')}
      onCreate={() => { setGuideTarget(null); setDraftDesign(undefined); router.push('/create'); }}
      onOpenInvitation={(id, step) => {
        const tools: (DetailMode | undefined)[] = ['edit', 'design', 'guests', undefined, 'eventpage'];
        setGuideTarget({ id, tool: step >= 0 ? tools[step] : undefined });
        router.push({ pathname: '/invitation/[id]', params: { id } });
      }} />
    {offer && token && user ? <PlanOfferSheet feature={offer.feature} token={token} currentPlan={offer.coHost ? offer.plan : user.plan}
      coHost={offer.coHost} onClose={() => setOffer(null)} onExpired={expired} /> : null}
  </SafeAreaView></PlayBillingProvider>;
}

export default function App() {
  const [loaded, error] = useFonts({
    GatherlyJost: require('./assets/fonts/Jost.ttf'),
    GatherlyDMSans: require('./assets/fonts/DMSans.ttf'),
  });
  if (!loaded && !error) return <GatherlyLoading />;
  return <SafeAreaProvider><Workspace /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: paper },
  body: { flex: 1 },
  toolOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: paper },
  hidden: { display: 'none' },
  eventSummary: { gap: 6 },
  summaryLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toolPanel: { backgroundColor: surface, borderWidth: 1, borderColor: line, borderRadius: 16, overflow: 'hidden' },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9, minHeight: 52,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: line },
  disclosureContent: { paddingLeft: 24, backgroundColor: paper },
  toolTitle: { color: ink, fontFamily: workspaceTheme.fonts.ui, fontSize: 16, fontWeight: '600' },
  lockBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: soft, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 },
  lockText: { color: accent, fontSize: 12, fontWeight: '600' },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 48, alignSelf: 'flex-start' },
  brandBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 9, paddingHorizontal: workspaceGutter, paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: line },
  brandHome: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48 },
  compactHeader: { gap: 5 },
  compactBrand: { fontSize: 22 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  whatsNewButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  unreadDot: { position: 'absolute', top: 8, right: 8, width: 9, height: 9, borderRadius: 5,
    backgroundColor: workspaceTheme.colors.accentText, borderWidth: 1, borderColor: workspaceTheme.colors.paper },
  guideLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  guideLinkText: { color: accent, fontFamily: workspaceTheme.fonts.ui, fontSize: 15, fontWeight: '600' },
  brandName: { color: ink, fontFamily: serif, fontSize: 26, letterSpacing: -0.7 },
  content: { paddingHorizontal: workspaceGutter, paddingTop: 22, paddingBottom: workspaceNavigation.contentClearance, gap: 14 },
  stack: { gap: 18 },
  heading: { gap: 7, marginBottom: 6 },
  eyebrow: { color: accent, fontFamily: workspaceTheme.fonts.ui, fontSize: 11, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' },
  title: { color: ink, fontFamily: workspaceTheme.fonts.display, fontSize: 32, fontWeight: '500', lineHeight: 39, letterSpacing: -0.8 },
  startButton: { alignSelf: 'flex-start' },
  description: { color: muted, fontFamily: workspaceTheme.fonts.ui, fontSize: 15, lineHeight: 23 },
  form: { gap: 10 },
  authDivider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 8 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: line },
  dividerText: { color: muted, fontFamily: workspaceTheme.fonts.ui, fontSize: 14 },
  signInPanel: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: 22 },
  signInHeading: { gap: 4 },
  signInForm: { gap: 14 },
  authField: { gap: 6 },
  passwordRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: line,
    borderRadius: 12, backgroundColor: surface },
  passwordInput: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 14, color: ink,
    fontFamily: workspaceTheme.fonts.ui, fontSize: 16 },
  passwordToggle: { minWidth: 54, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  authHelp: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-end' },
  authActionText: { color: accent, fontFamily: workspaceTheme.fonts.ui, fontSize: 14, fontWeight: '600' },
  authLinks: { alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderColor: line, paddingTop: 14 },
  authSwitch: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
  authLink: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  label: { color: ink, fontFamily: workspaceTheme.fonts.ui, fontSize: 14, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderColor: line, borderRadius: 12,
    paddingHorizontal: 14, backgroundColor: surface, color: ink, fontFamily: workspaceTheme.fonts.ui, fontSize: 16 },
  button: { minHeight: 48, borderRadius: 24, backgroundColor: ink, paddingHorizontal: 18,
    alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: surface, fontFamily: workspaceTheme.fonts.ui, fontWeight: '700', fontSize: 15 },
  secondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: line },
  compactButton: { flexGrow: 1, flexBasis: '44%', minHeight: 48, paddingHorizontal: 10 },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  sectionTitle: { color: ink, fontFamily: workspaceTheme.fonts.display, fontWeight: '600', fontSize: 21, marginTop: 6 },
  groupLabel: { color: accent, fontFamily: workspaceTheme.fonts.ui, fontWeight: '600', fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' },
  secondaryText: { color: ink },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.76 },
  error: { color: danger, fontFamily: workspaceTheme.fonts.ui, fontSize: 14, lineHeight: 20 },
  card: { backgroundColor: surface, borderWidth: 1, borderColor: line, borderRadius: 16, padding: 16, gap: 5 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cardCopy: { flex: 1, flexShrink: 1, gap: 4 },
  cardTitle: { color: ink, fontFamily: workspaceTheme.fonts.display, fontWeight: '500', fontSize: 19, lineHeight: 24 },
  cardStatus: { color: accent, fontFamily: workspaceTheme.fonts.ui, fontWeight: '600', fontSize: 13 },
  meta: { color: muted, fontFamily: workspaceTheme.fonts.ui, fontSize: 14, lineHeight: 20 },
  role: { color: accent, fontFamily: workspaceTheme.fonts.ui, fontSize: 13, fontWeight: '600', marginTop: 3 },
  chevron: { color: muted, fontSize: 25 },
  paperMark: { width: 56, height: 76, borderRadius: 4, borderWidth: 1, borderColor: '#B6A58D',
    backgroundColor: soft, alignItems: 'center', justifyContent: 'center', gap: 4 },
  paperArch: { width: 19, height: 25, borderWidth: 1, borderColor: '#A59176', borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  paperLine: { width: 29, height: 1, backgroundColor: '#A59176' },
  paperLineShort: { width: 19, height: 1, backgroundColor: '#A59176' },
  empty: { padding: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: line, borderRadius: 16, gap: 6 },
  detail: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: line, gap: 4 },
  lastDetail: { borderBottomWidth: 0 },
  detailValue: { color: muted, fontSize: 16, lineHeight: 22 },
  search: { gap: 9 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1, minWidth: 0 },
  searchButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: line, borderRadius: 24 },
  link: { color: accent, fontFamily: workspaceTheme.fonts.ui, fontWeight: '700', fontSize: 14, marginTop: 5 },
});
