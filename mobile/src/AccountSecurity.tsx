import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError } from './api';
import InlineFeedback from './InlineFeedback';
import DirectionalChevron from './DirectionalChevron';
import { workspaceTheme as t } from './workspace-theme';

type SecuritySettings = { email: string; emailVerified: boolean; hasPassword: boolean; googleLinked: boolean; appleLinked?: boolean };
type Action = 'password' | 'email';

export default function AccountSecurity({ token, settings, onExpired, onTokenChanged, pendingSettings }: {
  token: string; settings: SecuritySettings; onExpired: () => void; onTokenChanged: (token: string) => Promise<void>; pendingSettings: boolean;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [email, setEmail] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  function open(value: Action | null) {
    setAction(value); setEmail(''); setCurrent(''); setNext(''); setRepeat(''); setMessage(null);
  }
  async function submit(kind: Action | 'delete' | 'verify') {
    if (busy || pendingSettings) return;
    if (kind === 'password' && (next.length < 8 || next !== repeat || !current)) {
      setMessage({ tone: 'error', text: 'Enter your current password and matching new passwords of at least 8 characters.' }); return;
    }
    if (kind === 'email' && !email.trim()) { setMessage({ tone: 'error', text: 'Enter your new email address.' }); return; }
    setBusy(true); setMessage(null);
    try {
      const result = await api.accountSecurity(token, kind === 'password'
        ? { action: kind, currentPassword: current, newPassword: next }
        : kind === 'email' ? { action: kind, email: email.trim() } : { action: kind });
      if (kind === 'password') {
        if (!result.token) throw new Error('Sign in again to continue.');
        await onTokenChanged(result.token);
      }
      open(null);
      setMessage({ tone: 'success', text: kind === 'password' ? 'Password updated.' : kind === 'email'
        ? 'Check your current email for the approval link. Complete the change on the Gatherly website.'
        : kind === 'delete' ? 'Check your email and open the secure confirmation link to finish deleting your account.' : 'Check your email for a verification link.' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired();
      else setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Could not update account security.' });
    } finally { setBusy(false); }
  }
  const field = (label: string, value: string, change: (v: string) => void, password = true) => <View style={s.field}>
    <Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} value={value} onChangeText={change}
      secureTextEntry={password} autoCapitalize="none" autoCorrect={false} keyboardType={password ? 'default' : 'email-address'}
      maxLength={password ? 200 : 200} style={s.input} />
  </View>;
  return <View style={s.panel}>
    <Text accessibilityRole="header" style={s.heading}>Security</Text>
    {pendingSettings ? <Text style={s.muted}>Save your profile and preferences before making security changes.</Text> : null}
    <Text style={s.muted}>Email {settings.emailVerified ? 'verified' : 'not verified'} · {[settings.googleLinked && 'Google linked', settings.appleLinked && 'Apple linked', settings.hasPassword && 'Password sign-in'].filter(Boolean).join(' · ') || 'No password set'}</Text>
    {!settings.emailVerified ? <Pressable accessibilityRole="button" disabled={busy || pendingSettings} onPress={() => void submit('verify')} style={s.row}><Text style={s.label}>Send verification email</Text><DirectionalChevron direction="right" color={t.colors.accentText} /></Pressable> : null}
    {settings.emailVerified && action !== 'email' ? <Pressable accessibilityRole="button" onPress={() => open('email')} style={s.row}><Text style={s.label}>Change email</Text><DirectionalChevron direction="right" color={t.colors.accentText} /></Pressable> : null}
    {settings.hasPassword && action !== 'password' ? <Pressable accessibilityRole="button" onPress={() => open('password')} style={s.row}><Text style={s.label}>Change password</Text><DirectionalChevron direction="right" color={t.colors.accentText} /></Pressable> : null}
    {action ? <View style={s.field}>
      {action === 'email' ? field('New email', email, setEmail, false) : <>
        {field('Current password', current, setCurrent)}{field('New password', next, setNext)}{field('Confirm new password', repeat, setRepeat)}
      </>}
      <Pressable accessibilityRole="button" disabled={busy || pendingSettings} onPress={() => void submit(action)} style={[s.primary, (busy || pendingSettings) && { opacity: .5 }]}><Text style={s.primaryText}>{busy ? 'Working…' : action === 'email' ? 'Send approval email' : 'Update password'}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => open(null)} style={s.row}><Text style={s.label}>Cancel</Text></Pressable>
    </View> : null}
    <Pressable accessibilityRole="button" disabled={busy || pendingSettings} onPress={() => Alert.alert('Delete account?', 'After email confirmation, your account, owned invitations and associated photos will be permanently deleted. Billing receipts are retained. We will check eligibility and send a confirmation link.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Send link', style: 'destructive', onPress: () => void submit('delete') },
    ])} style={s.row}><Text style={[s.label, { color: t.colors.danger }]}>Request account deletion</Text></Pressable>
    {message ? <InlineFeedback tone={message.tone}>{message.text}</InlineFeedback> : null}
  </View>;
}

const s = StyleSheet.create({
  panel: { padding: 18, gap: 9, borderWidth: 1, borderColor: t.colors.line, borderRadius: 16, backgroundColor: t.colors.surface },
  heading: { fontFamily: t.fonts.display, fontSize: 19, lineHeight: 24, fontWeight: '600', color: t.colors.ink },
  muted: { color: t.colors.muted, fontSize: 14 }, label: { color: t.colors.ink, fontSize: 16, fontWeight: '600' },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  field: { gap: 9 }, input: { minHeight: 48, borderWidth: 1, borderColor: t.colors.lineStrong, borderRadius: 12, paddingHorizontal: 14, color: t.colors.ink },
  primary: { minHeight: 48, borderRadius: 24, backgroundColor: t.colors.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: t.colors.surface, fontSize: 16, fontWeight: '700' },
});
