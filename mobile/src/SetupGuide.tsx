import InlineFeedback from './InlineFeedback';
import DirectionalChevron from './DirectionalChevron';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import FloatingGuidePanel from './FloatingGuidePanel';
import * as SecureStore from 'expo-secure-store';
import { workspaceTheme as theme } from './workspace-theme';
import SetupGuideVisual from './SetupGuideVisual';
import { MotionReveal, useReducedMotion } from './WorkspaceMotion';
import { api, type Invitation } from './api';
import { setupChecks, type CheckState, type PageProgress } from './setup-progress';

const steps = [
  { title: 'Add event details', text: 'Add your event title and date. You can also include a location and host name.', action: 'Edit event details', destination: 'invitations' },
  { title: 'Make it yours', text: 'Open an invitation from Invitations, then choose Card & envelope to edit the wording, paper and opening.', action: 'Open invitations', destination: 'invitations' },
  { title: 'Add your guests', text: 'Open your invitation and go to Guests & access. Add guests to manage their replies and personal links.', action: 'Open invitations', destination: 'invitations' },
  { title: 'Share and follow replies', text: 'Open your invitation and use its sharing options to send the guest link. Return to the guest list to follow RSVPs.', action: 'Open invitations', destination: 'invitations' },
  { title: 'Set up an Event Page', text: 'If your plan includes Event Pages, open the Event Page editor from your invitation. Preview the page and choose its visibility before publishing.', action: 'Open invitations', destination: 'invitations' },
] as const;
const compactTips = [
  'Add a title and date. Location and host name are optional.',
  'Edit the card wording, paper and envelope opening.',
  'Add guests to create personal links and track replies.',
  'Share your invitation, then follow RSVPs in the guest list.',
  'Preview your Event Page and choose who can see it before publishing.',
];

type Progress = { step: number; dismissed: boolean; finished: boolean; sharedIds?: string[] };
const initial: Progress = { step: 0, dismissed: false, finished: false };

/** Progress belongs to this account on this device. Storage failure leaves the guide usable. */
export function useSetupGuide(userId?: string) {
  const [saved, setSaved] = useState<{ id: string; progress: Progress } | null>(null);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const key = userId ? 'gatherly.guide.v1.' + userId.replace(/[^A-Za-z0-9._-]/g, '_') : null;
  useEffect(() => {
    let active = true;
    if (!key) return () => { active = false; };
    void SecureStore.getItemAsync(key).then(value => {
      let progress = initial;
      try {
        const parsed = value ? JSON.parse(value) as Partial<Progress> : {};
        progress = { step: Number.isInteger(parsed.step) && parsed.step! >= 0 && parsed.step! < steps.length ? parsed.step! : 0,
          dismissed: parsed.dismissed === true, finished: parsed.finished === true,
          sharedIds: Array.isArray(parsed.sharedIds) ? parsed.sharedIds.filter(id => typeof id === 'string').slice(-100) : [] };
      } catch { /* Start at the first step if stored progress is invalid. */ }
      if (active) setSaved({ id: key, progress });
    }).catch(() => { if (active) setSaved({ id: key, progress: initial }); });
    return () => { active = false; };
  }, [key]);
  const progress = saved?.id === key ? saved.progress : null;
  useEffect(() => {
    if (key && saved?.id === key) void SecureStore.setItemAsync(key, JSON.stringify(saved.progress)).catch(() => undefined);
  }, [key, saved]);
  function update(patch: Partial<Progress>) {
    if (key) setSaved(previous => ({ id: key, progress: { ...(previous?.id === key ? previous.progress : initial), ...patch } }));
  }
  return {
    progress, open: Boolean(openFor === key && key && progress),
    show: () => { if (progress) { update(progress.finished ? { step: 0, finished: false, dismissed: true } : { dismissed: true }); setOpenFor(key); } },
    close: () => { update({ dismissed: true }); setOpenFor(null); },
    dismiss: () => update({ dismissed: true }),
    go: (step: number) => update({ step: Math.max(0, Math.min(steps.length - 1, step)) }),
    finish: () => { update({ finished: true, dismissed: true }); setOpenFor(null); },
    markShared: (id: string, shared: boolean) => {
      const ids = (progress?.sharedIds ?? []).filter(value => value !== id);
      update({ sharedIds: shared ? [...ids, id].slice(-100) : ids });
    },
  };
}

export function SetupGuidePrompt({ onStart, onDismiss }: { onStart: () => void; onDismiss: () => void }) {
  return <View style={s.prompt}>
    <Text style={s.promptTitle}>New to Gatherly?</Text>
    <Text style={s.body}>Get a quick walkthrough of your first invitation.</Text>
    <View style={s.row}>
      <Pressable accessibilityRole="button" onPress={onStart} style={s.primary}><Text style={s.primaryText}>Start walkthrough</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={onDismiss} style={s.plain}><Text style={s.link}>Dismiss</Text></Pressable>
    </View>
  </View>;
}

export function SetupGuide({ visible, floating, launchPoint, step, token, sharedIds, onMarkShared, onClose, onStep, onFinish, onOpenInvitation, onCreate, onBrowseDesigns }: {
  visible: boolean; step: number; onClose: () => void; onStep: (step: number) => void; onFinish: () => void;
  floating: boolean;
  launchPoint?: { x: number; y: number } | null;
  token: string | null; sharedIds: string[]; onMarkShared: (id: string, shared: boolean) => void;
  onOpenInvitation: (id: string, step: number) => void; onCreate: () => void; onBrowseDesigns: () => void;
}) {
  const reduced = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const initialized = useRef(false);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Invitation | null>(null);
  const [page, setPage] = useState<PageProgress | null>(null);
  const [listAttempt, setListAttempt] = useState(-1);
  const [detailKey, setDetailKey] = useState('');
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [pageError, setPageError] = useState(false);
  const [picker, setPicker] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [summaryView, setSummaryView] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [fieldsVisible, setFieldsVisible] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!visible || !token) return;
    const controller = new AbortController();
    api.invitations(token, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setError('');
      const next = [...result.invitations].sort((a, b) => (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0));
      setInvitations(next);
      setSelectedId(previous => next.some(inv => inv.id === previous) ? previous : next[0]?.id ?? null);
    }).catch(problem => { if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Could not load invitations.'); })
      .finally(() => { if (!controller.signal.aborted) setListAttempt(attempt); });
    return () => controller.abort();
  }, [visible, token, attempt]);
  useEffect(() => {
    if (!visible || !token || !selectedId || listAttempt !== attempt || error) return;
    const controller = new AbortController();
    api.invitation(selectedId, token, controller.signal).then(result => {
      if (!controller.signal.aborted) { setDetail(result.invitation); setDetailError(''); }
    }).catch(problem => { if (!controller.signal.aborted) setDetailError(problem instanceof Error ? problem.message : 'Could not load details.'); })
      .finally(() => { if (!controller.signal.aborted) setDetailKey(selectedId + ':' + attempt); });
    api.eventPageProgress(selectedId, token, controller.signal).then(result => {
      if (!controller.signal.aborted) { setPage(result); setPageError(false); }
    }).catch(() => { if (!controller.signal.aborted) setPageError(true); });
    return () => controller.abort();
  }, [visible, token, selectedId, listAttempt, error, attempt]);
  const loading = listAttempt !== attempt;
  const detailLoading = Boolean(selectedId && detailKey !== selectedId + ':' + attempt);
  const selected = invitations.find(inv => inv.id === selectedId);
  const invitation = selected ? { ...selected, ...(detail?.id === selectedId ? detail : {}) } : null;
  const shared = Boolean(selectedId && sharedIds.includes(selectedId));
  const checks = setupChecks(invitation, page, shared);
  const completed = checks.slice(0, 4).filter(check => check.state === 'complete').length;
  const ready = !loading && !detailLoading && !error && !detailError && Boolean(invitation && detail?.id === selectedId);
  const nextIndex = checks.slice(0, 4).findIndex(check => check.state !== 'complete');
  // Resume at the next unfinished task when opening the guide.
  useEffect(() => {
    if (!visible) { initialized.current = false; return; }
    if (initialized.current || loading || error || (selectedId && !ready)) return;
    initialized.current = true;
    onStep(nextIndex < 0 ? 0 : nextIndex);
  }, [visible, loading, error, selectedId, ready, nextIndex, onStep]);
  const statusLabel: Record<CheckState, string> = { complete: 'Done', partial: 'Needs details', empty: 'Not set up', unknown: 'Unknown', optional: 'Optional' };
  const missingFields = ready && step < 4 ? checks[step].fields.filter(field => !field.filled && !field.optional) : [];
  function go(index: number) {
    setSummaryView(false); setExpanded(false); setFieldsVisible(false); onStep(index);
    scroll.current?.scrollTo({ y: 0, animated: reduced === false });
  }
  function close() {
    initialized.current = false; setExpanded(false); setPicker(false); setSummaryView(false); setCollapsed(false); setFieldsVisible(false);
    // Refresh saved details when returning from an editor.
    setAttempt(n => n + 1); onClose();
  }
  function finish() {
    initialized.current = false; setExpanded(false); setPicker(false); setSummaryView(false); setCollapsed(false); setFieldsVisible(false);
    setAttempt(n => n + 1); onFinish();
  }
  const current = steps[step];
  const actions = ['Edit event details', 'Open card editor', 'Add guests', 'Open sharing actions', 'Open Event Page'];
  const canOpen = ready && Boolean(invitation) && (step !== 4 || page?.allowed);
  function leaveForTask() {
    if (floating) setCollapsed(true);
    else close();
  }
  function openCurrent() {
    if (invitation && canOpen) { leaveForTask(); onOpenInvitation(invitation.id, step); }
    else if (!invitation && !loading && !error) { leaveForTask(); onCreate(); }
  }
  function viewInvitation() {
    leaveForTask();
    if (invitation) onOpenInvitation(invitation.id, -1);
    else onCreate();
  }
  function showSummary() {
    setSummaryView(true); setExpanded(false); scroll.current?.scrollTo({ y: 0, animated: false });
  }
  if (!visible) return null;
  const content = (
    <ScrollView ref={scroll} contentContainerStyle={s.panelScroll} nestedScrollEnabled>
      <View style={s.guideHeader}>
        {!loading && !error && !detailLoading && !detailError ? <>
          <Text style={s.hint}>{completed} of 4 setup tasks complete</Text>
          <View style={s.progress} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 4, now: completed }}>
            {checks.slice(0, 4).map((check, index) => <View key={index} style={[s.segment, check.state === 'complete' && s.filled,
              check.state === 'partial' && s.partial]} />)}
          </View>
          {invitation && completed < 4 ? <Text style={s.attentionText}>{4 - completed} setup {4 - completed === 1 ? 'task' : 'tasks'} remaining</Text> : null}
          {invitations.length > 1 ? <>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: picker }} onPress={() => setPicker(value => !value)} style={s.selector}>
              <View style={s.rowBetween}><Text style={s.link}>{selected?.title || 'Untitled invitation'}</Text>
                <DirectionalChevron direction={picker ? 'up' : 'down'} color={c.accentText} /></View>
            </Pressable>
            {picker ? <ScrollView style={s.pickerList} nestedScrollEnabled>{invitations.map(inv => <Pressable key={inv.id} accessibilityRole="button" accessibilityState={{ selected: inv.id === selectedId }}
              onPress={() => { if (inv.id !== selectedId) { initialized.current = false; setDetail(null); setPage(null); setDetailError(''); setPageError(false); setDetailKey(''); setSelectedId(inv.id); }
                setPicker(false); setSummaryView(false); }} style={s.selector}>
              <Text style={s.link}>{inv.title || 'Untitled invitation'}{inv.id === selectedId ? ' ✓' : ''}</Text>
            </Pressable>)}</ScrollView> : null}
          </> : selected ? <Text style={s.hint}>{selected.title || 'Untitled invitation'}</Text> : null}
        </> : null}
      </View>
      <View style={s.guideContent}>
        {loading || detailLoading ? <View style={s.row}><ActivityIndicator color={c.accentText} /><Text style={s.hint}>Checking saved details…</Text></View> :
          error || detailError ? <View style={s.fieldList}>
            <InlineFeedback tone="error">{error || detailError}</InlineFeedback>
            <Pressable accessibilityRole="button" style={s.secondary} onPress={() => setAttempt(n => n + 1)}><Text style={s.link}>Try again</Text></Pressable>
          </View> : <>
            {summaryView ? <View style={s.stepContent}>
              <Text accessibilityRole="header" style={s.title}>Setup summary</Text>
              <Text style={s.body}>{completed === 4 ? 'Your core setup is complete.' : 'You can return to the guide to finish the remaining tasks.'}</Text>
            </View> : <MotionReveal key={step} style={s.stepContent}>
              <Text style={s.eyebrow}>{step === 4 ? 'Optional' : 'Step ' + (step + 1) + ' of 4'}</Text>
              <Text accessibilityRole="header" style={s.title}>{!invitation ? 'Start an invitation' : current.title}</Text>
              {!floating ? <SetupGuideVisual step={step} /> : null}
              <Text style={s.body}>{!invitation ? 'Choose a design and add your event details. You can change them later.' : floating ? compactTips[step] : current.text}</Text>
              {floating ? <>
                {missingFields.length ? <View style={s.attentionBox} accessibilityLiveRegion="polite">
                  <Text style={s.attentionText}>Needs setup</Text>
                  {missingFields.map(field => <Text key={field.label} style={s.attentionField}>• {field.label}</Text>)}
                </View> : null}
                {invitation && canOpen ? <Pressable accessibilityRole="button" style={s.primary} onPress={openCurrent}>
                  <Text style={s.primaryText}>{actions[step]}</Text></Pressable> : null}
                {ready && step === 3 && selectedId && !((invitation?.repliedCount ?? 0) > 0) ? <Pressable accessibilityRole="button" style={s.secondary}
                  onPress={() => onMarkShared(selectedId, !shared)}><Text style={s.link}>{shared ? 'Undo shared mark' : 'Mark as shared'}</Text></Pressable> : null}
                {ready && step === 4 && page && !page.allowed ? <Text style={s.hint}>Available on Letter and Suite.</Text> : null}
                {ready ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: fieldsVisible }} style={s.compactDisclosure}
                  onPress={() => setFieldsVisible(value => !value)}><Text style={s.link}>{fieldsVisible ? 'Hide step details' : 'Step details'}</Text></Pressable> : null}
                {fieldsVisible ? <SetupGuideVisual step={step} /> : null}
              </> : null}
              {ready && step === 4 && !page ? <View style={s.fieldList}>
                <Text style={s.hint}>{pageError ? 'Could not check Event Page status.' : 'Checking Event Page status…'}</Text>
                {pageError ? <Pressable accessibilityRole="button" style={s.plain} onPress={() => setAttempt(n => n + 1)}><Text style={s.link}>Try again</Text></Pressable> : null}
              </View> : ready && (!floating || fieldsVisible) ? <View style={s.fieldList}>
                {checks[step].fields.map(field => <View key={field.label} style={s.checkRow}>
                  <Text style={s.checkTitle}>{field.label}{field.optional ? ' (optional)' : ''}</Text>
                  <Text style={[s.checkStatus, field.filled ? s.completeText : !field.optional && s.attentionText]}>{field.filled ? 'Done' : field.optional ? 'Optional' : 'Missing'}</Text>
                </View>)}
                {checks[step].note ? <Text style={s.hint}>{checks[step].note}</Text> : null}
                {!floating && step === 3 && selectedId && !((invitation?.repliedCount ?? 0) > 0) ? <Pressable accessibilityRole="button" style={s.secondary}
                  onPress={() => onMarkShared(selectedId, !shared)}><Text style={s.link}>{shared ? 'Undo shared mark' : 'Mark as shared'}</Text></Pressable> : null}
              </View> : !ready ? <Text style={s.hint}>Create an invitation to start tracking saved details.</Text> : null}
            </MotionReveal>}
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={s.disclosure} onPress={() => setExpanded(value => !value)}>
              <View style={s.rowBetween}><Text style={s.link}>{expanded ? 'Hide setup steps' : 'View all setup steps'}</Text>
                <DirectionalChevron direction={expanded ? 'up' : 'down'} color={c.accentText} /></View>
            </Pressable>
            {expanded ? <View style={s.fieldList}>
              {checks.map((check, index) => <Pressable key={steps[index].title} accessibilityRole="button"
                accessibilityState={{ selected: !summaryView && step === index }} onPress={() => go(index)}
                style={[s.checkRow, !summaryView && step === index && s.currentRow]}>
                <Text style={s.checkTitle}>{steps[index].title}</Text>
                <Text style={[s.checkStatus, check.state === 'complete' ? s.completeText :
                  index < 4 && (check.state === 'empty' || check.state === 'partial') && s.attentionText]}>{statusLabel[check.state]}</Text>
              </Pressable>)}
              <Text style={s.hint}>Event Pages are optional and do not count toward setup progress.</Text>
            </View> : null}
          </>}
      </View>
      <View style={s.guideFooter}>
        {summaryView ? <Pressable accessibilityRole="button" style={s.primary} onPress={viewInvitation}>
          <Text style={s.primaryText}>{invitation ? 'Open invitation' : 'Create invitation'}</Text>
        </Pressable> : loading || error || detailLoading || detailError ? null :
          !invitation ? <View style={s.rowBetween}>
            <Pressable accessibilityRole="button" style={s.plain} onPress={() => { leaveForTask(); onBrowseDesigns(); }}><Text style={s.link}>Browse designs</Text></Pressable>
            <Pressable accessibilityRole="button" style={s.primary} onPress={openCurrent}><Text style={s.primaryText}>Create invitation</Text></Pressable>
          </View> : <>
            {!floating && step !== 4 && checks[step].state === 'complete' ? <Pressable accessibilityRole="button" style={s.primary}
              onPress={() => nextIndex >= 0 ? go(nextIndex) : showSummary()}>
              <Text style={s.primaryText}>{nextIndex >= 0 ? 'Continue to ' + steps[nextIndex].title.toLowerCase() : 'View setup summary'}</Text>
            </Pressable> : !floating && canOpen ? <Pressable accessibilityRole="button" style={s.primary} onPress={openCurrent}><Text style={s.primaryText}>{actions[step]}</Text></Pressable> : null}
            {!floating && step !== 4 && checks[step].state === 'complete' && canOpen ? <Pressable accessibilityRole="button" style={s.plain} onPress={openCurrent}>
              <Text style={s.link}>{actions[step]}</Text></Pressable> : null}
            <View style={s.rowBetween}>
              {step > 0 ? <Pressable accessibilityRole="button" style={s.plain} onPress={() => go(step - 1)}><Text style={s.link}>Back</Text></Pressable> : <View />}
              <Pressable accessibilityRole="button" style={s.plain} onPress={() => {
                if (step < 4) go(step + 1); else showSummary();
              }}><View style={s.row}><Text style={s.link}>{step < 4 ? 'Next step' : 'View summary'}</Text>
                <DirectionalChevron direction="right" color={c.accentText} /></View></Pressable>
            </View>
          </>}
        {summaryView ? <Pressable accessibilityRole="button" style={s.plain} onPress={finish}><Text style={s.link}>Finish walkthrough</Text></Pressable> : null}
      </View>
    </ScrollView>
  );
  return floating ? <FloatingGuidePanel collapsed={collapsed} launchPoint={launchPoint} onClose={close} onCollapse={() => {
    if (collapsed) setAttempt(n => n + 1);
    setCollapsed(value => !value);
  }}>{content}</FloatingGuidePanel> : <Modal visible animationType={reduced === false ? 'slide' : 'none'} onRequestClose={close}>
    <SafeAreaView style={s.screen}>
      <View style={[s.guideHeader, s.rowBetween]}>
        <Text accessibilityRole="header" style={s.promptTitle}>Setup guide</Text>
        <Pressable accessibilityRole="button" style={s.plain} onPress={close}><Text style={s.link}>Close</Text></Pressable>
      </View>
      {content}
    </SafeAreaView>
  </Modal>;
}
const c = theme.colors;
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.paper },
  compactDisclosure: { minHeight: 44, justifyContent: 'center' },
  attentionBox: { backgroundColor: '#fff3e3', borderRadius: 12, padding: 12, gap: 3 },
  attentionText: { color: '#87480e', fontFamily: theme.fonts.ui, fontSize: 14, fontWeight: '700' },
  attentionField: { color: '#75451c', fontFamily: theme.fonts.ui, fontSize: 14, lineHeight: 20 },
  panelScroll: { paddingBottom: 12 },
  guideHeader: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line },
  guideContent: { padding: 16, gap: 12, width: '100%' },
  guideFooter: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, gap: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  disclosure: { minHeight: 48, justifyContent: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  pickerList: { maxHeight: 180 },
  content: { padding: 24, gap: 20, maxWidth: 560, width: '100%', alignSelf: 'center' },
  stepContent: { gap: 14 },
  prompt: { padding: 16, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface },
  promptTitle: { color: c.ink, fontFamily: theme.fonts.display, fontSize: 20, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  eyebrow: { color: c.accentText, fontFamily: theme.fonts.ui, fontWeight: '700', fontSize: 13 },
  title: { color: c.ink, fontFamily: theme.fonts.display, fontSize: 32 },
  body: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 16, lineHeight: 24 },
  hint: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 14, lineHeight: 20 },
  progress: { flexDirection: 'row', gap: 6 },
  progressPanel: { gap: 10, padding: 16, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
  segment: { flex: 1, height: 7, borderRadius: 4, backgroundColor: c.line },
  filled: { backgroundColor: c.accentText },
  partial: { backgroundColor: c.accent },
  selector: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line },
  checkRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line },
  currentRow: { backgroundColor: c.paperAlt, borderRadius: 8, paddingHorizontal: 8 },
  checkTitle: { flex: 1, color: c.ink, fontFamily: theme.fonts.ui, fontSize: 15, fontWeight: '600' },
  checkStatus: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 14 },
  completeText: { color: '#315643', fontWeight: '600' },
  fieldList: { gap: 4 },
  primary: { minHeight: 48, paddingHorizontal: 18, borderRadius: 24, justifyContent: 'center', backgroundColor: c.ink },
  primaryText: { color: c.surface, fontFamily: theme.fonts.ui, fontWeight: '700', fontSize: 15 },
  secondary: { minHeight: 48, paddingHorizontal: 18, borderRadius: 24, borderWidth: 1, borderColor: c.line, justifyContent: 'center', alignSelf: 'flex-start' },
  plain: { minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' },
  link: { color: c.accentText, fontFamily: theme.fonts.ui, fontWeight: '700', fontSize: 15 },
  disabled: { color: c.muted, opacity: .5 },
});
