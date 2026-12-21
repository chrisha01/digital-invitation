import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import GoogleSignIn from './GoogleSignIn';
import AppleSignIn from './AppleSignIn';
import LegalLinks from './LegalLinks';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiOrigin, ApiError, saveToken, type User } from './api';
import { queueWelcome } from './whats-new-state';

type SignupResult = {
  token?: string; user?: User; newAccountId?: string; verification: 'sent' | 'failed' | 'skipped'; error?: string;
};

export default function SignUp({ onBack, onSignedIn }: {
  onBack: () => void; onSignedIn: (token: string, user: User) => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verification, setVerification] = useState<'sent' | 'failed' | 'skipped' | null>(null);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const emailInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (busy) return;
    if (!name.trim()) { setError('Tell us your name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    if (password.length < 8) { setError('Use at least 8 characters for your password.'); return; }
    setBusy(true); setError('');
    try {
      const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/signup', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
      });
      const result = await response.json().catch(() => null) as SignupResult | null;
      if (!response.ok) throw new ApiError(result?.error || 'Could not create your account.', response.status);
      if (!result) throw new Error('Gatherly returned an unexpected response.');
      setPassword('');
      if (result.newAccountId) await queueWelcome(result.newAccountId);
      if (result.token && result.user) {
        await saveToken(result.token);
        onSignedIn(result.token, result.user);
      } else if (result.verification === 'sent' || result.verification === 'failed' || result.verification === 'skipped') {
        setVerification(result.verification);
      } else throw new Error('Your account may have been created. Please return to sign in.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not create your account. Please try again.');
    } finally { setBusy(false); }
  }

  async function resendVerification() {
    if (resending || resent) return;
    setResending(true); setError('');
    try {
      const response = await fetchWithDeadline(apiOrigin() + '/api/auth/verify', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!response.ok) throw new Error(response.status === 429
        ? 'Too many requests. Please try again later.' : 'Could not request another link. Please try again.');
      setResent(true);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not request another link.');
    } finally { setResending(false); }
  }

  return <SafeAreaView style={styles.safe}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FloatingBackFrame label="Sign in" onBack={onBack} disabled={busy || resending}>{onScroll => (
      <ScrollView onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, floatingBackSpacing]}>
        {verification ? <View style={styles.group}>
          <Text accessibilityRole="header" style={styles.title}>{verification === 'sent' ? 'Check your email' : 'Confirm your email'}</Text>
          <Text style={styles.description}>{verification === 'sent'
            ? `We sent a confirmation link to ${email.trim()}. Open it, then return here to sign in.`
            : 'Your account was created, but we could not confirm email delivery. You can request another link below.'}</Text>
          {resent ? <InlineFeedback tone="info">If confirmation is needed, another link has been requested. Check your inbox and spam folder.</InlineFeedback> : null}
          {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
          {!resent ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: resending }} disabled={resending}
            style={styles.primary} onPress={() => void resendVerification()}>
            {resending ? <ActivityIndicator color="#fffaf2" /> : <Text style={styles.primaryText}>Request another link</Text>}
          </Pressable> : null}
          <Pressable accessibilityRole="button" style={styles.back} onPress={onBack}><Text style={styles.backText}>Go to sign in</Text></Pressable>
        </View> : <View style={styles.group}>
          <Text style={styles.eyebrow}>YOUR WORKSPACE</Text>
          <Text accessibilityRole="header" style={styles.title}>Create your account</Text>
          <Text style={styles.description}>Save invitations and manage your events from any device.</Text>
          <AppleSignIn onSignedIn={onSignedIn} />
          <GoogleSignIn onSignedIn={onSignedIn} />
          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={styles.label}>Your name</Text>
              <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" accessibilityLabel="Your name" style={styles.input} value={name} onChangeText={setName}
                autoComplete="name" textContentType="name" maxLength={60} returnKeyType="next"
                onSubmitEditing={() => emailInput.current?.focus()} placeholder="Your name" placeholderTextColor="#786c5f" />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Email address</Text>
              <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" ref={emailInput} accessibilityLabel="Email address" style={styles.input} value={email} onChangeText={setEmail}
                autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress"
                maxLength={200} returnKeyType="next" onSubmitEditing={() => passwordInput.current?.focus()}
                placeholder="you@example.com" placeholderTextColor="#786c5f" />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <TextInput selectionColor="#b08d57" cursorColor="#7a5c32" ref={passwordInput} accessibilityLabel="Password" style={styles.input} value={password} onChangeText={setPassword}
                secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword"
                maxLength={200} returnKeyType="go" onSubmitEditing={() => void submit()}
                placeholder="At least 8 characters" placeholderTextColor="#786c5f" />
              <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
                onPress={() => setVisible(v => !v)} style={styles.visibility}><Text style={styles.backText}>{visible ? 'Hide password' : 'Show password'}</Text></Pressable>
            </View>
            {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} style={styles.primary} onPress={() => void submit()}>
              {busy ? <ActivityIndicator color="#fffaf2" /> : <Text style={styles.primaryText}>Create account</Text>}
            </Pressable>
          </View>
          <LegalLinks />
        </View>}
      </ScrollView>
      )}</FloatingBackFrame>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f5f1ea' }, flex: { flex: 1 },
  content: { padding: 24, gap: 20, width: '100%', maxWidth: 560, alignSelf: 'center', paddingBottom: 40 },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: '#62472d', fontSize: 16, fontWeight: '600' },
  group: { gap: 12 }, eyebrow: { color: '#765a3c', fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  title: { color: '#26221e', fontSize: 34, fontFamily: 'serif' },
  description: { color: '#51473c', fontSize: 16, lineHeight: 24 },
  form: { gap: 16, marginTop: 8 }, field: { gap: 6 }, label: { color: '#302820', fontSize: 15, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#cdbda8', borderRadius: 12, paddingHorizontal: 14, color: '#26221e', fontSize: 16, backgroundColor: '#fffaf4' },
  visibility: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  primary: { minHeight: 50, borderRadius: 25, backgroundColor: '#28231e', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  primaryText: { color: '#fffaf2', fontSize: 16, fontWeight: '600' },
  error: { color: '#823d2f', fontSize: 15, lineHeight: 21 },
});
