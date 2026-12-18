import InlineFeedback from './InlineFeedback';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Animated, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { api, ApiError, type PlanOffer, type User } from './api';
import WorkspaceIcon from './WorkspaceIcon';
import Pressable from './IconInteraction';
import { MotionReveal, useReducedMotion, workspaceMotion } from './WorkspaceMotion';
import { workspaceTheme as theme } from './workspace-theme';

export type PlanFeature = 'Event Pages' | 'Seating plan' | 'Gatherly Moments' | 'More invitations' | 'More guests';
const minimum: Record<PlanFeature, User['plan']> = {
  'Event Pages': 'letter', 'Seating plan': 'letter', 'Gatherly Moments': 'suite', 'More invitations': 'letter', 'More guests': 'letter',
};
const rank: Record<User['plan'], number> = { note: 0, letter: 1, suite: 2 };
export function featureLocked(plan: User['plan'], feature: PlanFeature) { return rank[plan] < rank[minimum[feature]]; }

type Props = {
  feature: PlanFeature | null; token: string; currentPlan: User['plan']; coHost?: boolean;
  onClose: () => void; onPlanChanged: (plan: User['plan']) => void; onExpired: () => void;
};

/** Stationery motifs distinguish the tiers without relying on colour alone. */
function PlanArtwork({ suite }: { suite: boolean }) {
  const ink = suite ? '#d9c493' : '#967341';
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={82} height={66} viewBox="0 0 82 66">
      {suite ? <>
        <Rect x={19} y={5} width={49} height={53} rx={4} fill="#314c40" stroke={ink} />
        <Rect x={13} y={9} width={49} height={53} rx={4} fill="#253d32" stroke={ink} />
        <G fill="none" stroke={ink} strokeWidth={1}>
          <Path d="M22 51V29a15 15 0 0 1 30 0v22M26 51V29a11 11 0 0 1 22 0v22M31 43h12M33 47h8" />
          <Path d="M69 9v13l-4-3-4 3V9" fill={ink} />
        </G>
      </> : <>
        <Rect x={10} y={12} width={61} height={43} rx={4} fill="#f5e9d5" stroke={ink} />
        <G fill="none" stroke={ink} strokeWidth={1.15} strokeLinejoin="round">
          <Path d="m11 16 29 23 30-23M11 52l22-18m37 18L48 34" />
          <Path d="M20 46h9" />
        </G>
        <Path d="m40 32 4 4-4 4-4-4z" fill={ink} />
      </>}
    </Svg>
  </View>;
}

function PlanButton({ children, disabled, onPress }: { children: ReactNode; disabled: boolean; onPress: () => void }) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  function move(toValue: number) {
    if (reduced !== false) { scale.setValue(1); return; }
    Animated.timing(scale, { toValue, duration: workspaceMotion.quick, easing: workspaceMotion.easing, useNativeDriver: true }).start();
  }
  useEffect(() => () => scale.stopAnimation(), [scale]);
  return <Animated.View style={{ transform: [{ scale }] }}>
    <Pressable accessibilityRole="button" disabled={disabled} onPressIn={() => move(.97)} onPressOut={() => move(1)}
      onPress={onPress} style={[s.button, disabled && s.disabled]}>{children}</Pressable>
  </Animated.View>;
}

export default function PlanOfferSheet({ feature, token, currentPlan, coHost, onClose, onPlanChanged, onExpired }: Props) {
  const [plans, setPlans] = useState<PlanOffer[]>([]);
  const [available, setAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checkout, setCheckout] = useState<{ url: string; returnOrigin: string } | null>(null);
  const reduced = useReducedMotion();
  const [attempt, setAttempt] = useState(0);
  const report = useCallback((problem: unknown) => {
    if (problem instanceof ApiError && problem.status === 401) { onExpired(); return; }
    setError(problem instanceof Error ? problem.message : 'Could not load plan options.');
  }, [onExpired]);
  useEffect(() => {
    let active = true;
    void api.plans(token).then(result => {
      if (active) { setPlans(result.plans); setAvailable(result.checkoutAvailable); }
    }).catch(problem => { if (active) report(problem); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token, attempt, report]);

  async function start(plan: 'letter' | 'suite') {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await api.checkout(token, plan);
      const url = new URL(result.url);
      if (url.protocol !== 'https:' || url.hostname !== 'bayadgate.com' || !result.returnOrigin) throw new Error('Checkout is unavailable.');
      setCheckout({ url: result.url, returnOrigin: result.returnOrigin });
    } catch (problem) { report(problem); }
    finally { setBusy(false); }
  }
  async function confirm(intent: string) {
    setCheckout(null); setBusy(true); setError('');
    try {
      const result = await api.confirmCheckout(token, intent);
      const session = await api.session(token);
      onPlanChanged(session.user.plan);
      if (result.confirmed) { onClose(); Alert.alert('Plan updated', 'Your account is ready to use the new plan.'); }
      else setError('Payment is not confirmed yet. Check your plan again before paying again.');
    } catch (problem) { report(problem); }
    finally { setBusy(false); }
  }
  function navigate(url: string) {
    try {
      const parsed = new URL(url);
      if (checkout && parsed.origin === checkout.returnOrigin && parsed.pathname === '/app/account') {
        const intent = parsed.searchParams.get('bayadgate_intent');
        if (intent && parsed.searchParams.get('paid') === '1') void confirm(intent);
        else { setCheckout(null); setError('Checkout ended. Check your plan before paying again.'); }
        return false;
      }
      return parsed.protocol === 'https:' && parsed.hostname === 'bayadgate.com' && !parsed.port && !parsed.username && !parsed.password;
    } catch { return false; }
  }
  function close() {
    if (busy) return;
    if (checkout) {
      Alert.alert('Leave checkout?', 'If you already paid, check your plan before trying again.', [
        { text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: () => { setCheckout(null); setError('Check your plan before starting another payment.'); } },
      ]);
    } else onClose();
  }
  const offers = plans.filter(plan => rank[plan.key] > rank[currentPlan] && (!feature || rank[plan.key] >= rank[minimum[feature]]));
  return <Modal visible animationType={reduced === false ? 'slide' : 'none'} onRequestClose={close}>
    <SafeAreaView style={s.root}>
      <View style={s.header}>
        <Text accessibilityRole="header" style={s.heading}>{checkout ? 'Secure checkout' : 'Plan options'}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close plan options" onPress={close} style={s.close}>
          <WorkspaceIcon name="close" color={theme.colors.ink} size={22} />
        </Pressable>
      </View>
      {checkout ? <WebView source={{ uri: checkout.url }} incognito originWhitelist={['*']} mixedContentMode="never"
        setSupportMultipleWindows={false} onShouldStartLoadWithRequest={request => navigate(request.url)}
        onError={() => { setCheckout(null); setError('Checkout could not load. Check your plan before trying again.'); }} /> :
        <ScrollView contentContainerStyle={s.content}>
          <Text style={s.intro}>{feature === 'More invitations' ? 'Your account has reached its invitation limit.'
            : feature === 'More guests' ? 'This invitation has reached its guest limit.'
            : feature ? `${feature} is included with a higher plan.` : 'Compare plans for your Gatherly account.'}</Text>
          {coHost ? <Text style={s.notice}>Only the invitation owner can upgrade this event’s plan.</Text> : loading || busy ?
            <ActivityIndicator color={theme.colors.accentText} accessibilityLabel="Loading plan options" /> : <>
              {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
              {!plans.length ? <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setError(''); setAttempt(n => n + 1); }} style={s.button}><Text style={s.buttonText}>Try again</Text></Pressable> : null}
              {offers.map(plan => <MotionReveal key={plan.key} style={[s.card, plan.key === 'suite' && s.suiteCard]}>
                <View style={s.cardHeading}>
                  <View style={s.headingCopy}>
                    <Text accessibilityRole="header" style={[s.planTitle, plan.key === 'suite' && s.suiteTitle]}>{plan.name} plan</Text>
                    <Text style={[s.price, plan.key === 'suite' && s.suiteTitle]}>{plan.amount}</Text>
                    <Text style={[s.muted, plan.key === 'suite' && s.suiteMuted]}>One-time payment</Text>
                  </View>
                  <PlanArtwork suite={plan.key === 'suite'} />
                </View>
                <Text style={s.body}>{plan.blurb}</Text>
                <View style={[s.features, plan.key === 'suite' && s.suiteFeatures]}>
                  {plan.features.map(item => <View key={item} style={s.featureRow}>
                    {item.includes('(currently unavailable)')
                      ? <WorkspaceIcon name="clock" color={theme.colors.muted} size={17} />
                      : <WorkspaceIcon name="check" color={theme.colors.accentText} size={17} />}
                    <Text style={[s.feature, item.includes('(currently unavailable)') && s.muted]}>{item}</Text>
                  </View>)}
                </View>
                <PlanButton disabled={!available} onPress={() => { if (plan.key !== 'note') void start(plan.key); }}>
                  <Text style={[s.buttonText, plan.key === 'suite' && s.suiteButtonText]}>Choose {plan.name}</Text>
                </PlanButton>
              </MotionReveal>)}
              {plans.length > 0 && !offers.length ? <Text style={s.muted}>{feature === 'More invitations'
                ? 'Suite has the highest limit. Remove an invitation to make room.' : 'No higher plan is available.'}</Text> : null}
              {!available && offers.length ? <Text style={s.muted}>Payments are temporarily unavailable.</Text> : null}
            </>}
        </ScrollView>}
    </SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.paper },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingVertical: 8, borderBottomWidth: 1, borderColor: theme.colors.line },
  heading: { fontSize: 25, color: theme.colors.ink, fontFamily: theme.fonts.brand },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 22, gap: 14, paddingBottom: 36 },
  intro: { color: theme.colors.ink, fontSize: 17, lineHeight: 25 },
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 16, padding: 18, gap: 8 },
  suiteCard: { backgroundColor: '#e8eee7', borderColor: '#b9cabb' },
  cardHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headingCopy: { flex: 1, gap: 2 },
  planTitle: { fontSize: 22, fontFamily: theme.fonts.brand, color: theme.colors.ink },
  price: { fontSize: 20, fontWeight: '700', color: theme.colors.ink },
  suiteTitle: { color: '#253d32' },
  suiteMuted: { color: '#4d6254' },
  features: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.line, paddingTop: 12 },
  suiteFeatures: { borderColor: '#b9cabb' },
  featureRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  muted: { fontSize: 14, color: theme.colors.muted }, body: { fontSize: 16, color: theme.colors.ink },
  feature: { flex: 1, fontSize: 14, lineHeight: 21, color: theme.colors.ink },
  button: { backgroundColor: theme.colors.ink, borderRadius: 24, minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  buttonText: { color: theme.colors.surface, fontSize: 16, fontWeight: '600' }, disabled: { opacity: 0.5 },
  suiteButtonText: { color: '#f7edda' },
  error: { color: theme.colors.danger, fontSize: 15, lineHeight: 22 },
  notice: { color: theme.colors.accentText, fontSize: 16, lineHeight: 23 },
});
