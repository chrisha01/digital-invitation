import { fetchWithDeadline } from './fetch-with-deadline';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as ExpoLinking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import Svg, { Path } from 'react-native-svg';
import { apiOrigin, saveToken, type User } from './api';
import { workspaceTheme as theme } from './workspace-theme';
import InlineFeedback from './InlineFeedback';
import { queueWelcome } from './whats-new-state';

const key = 'gatherly.google.pending';
const returnUrl = () => ExpoLinking.createURL('oauth/google');
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

async function exchangeCode(code: string, verifier: string) {
  const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/google/exchange', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, verifier }) });
  const result = await response.json() as { token?: string; user?: User; newAccount?: boolean; error?: string };
  if (!response.ok || !result.token || !result.user) throw new Error(result.error || 'Google sign-in failed.');
  if (result.newAccount) await queueWelcome(result.user.id);
  await saveToken(result.token);
  return { token: result.token, user: result.user };
}

function GoogleMark() {
  return <Svg width={20} height={20} viewBox="0 0 48 48" accessibilityElementsHidden>
    <Path fill="#FFC107" d="M43.6 24.5c0-1.5-.1-3-.4-4.5H24v8.5h11a9.5 9.5 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.8 6.1-15.3z" />
    <Path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-5l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.5H5.8v5.3C9.2 39.4 16 44 24 44z" />
    <Path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-3-.4-4.5H24v8.5h11c-.5 2.2-1.9 4.1-4.1 5.4l6.6 5.1c3.9-3.6 6.1-8 6.1-14.5z" />
    <Path fill="#EA4335" d="M12.6 27.3a12 12 0 0 1 0-6.6v-5.3H5.8a20 20 0 0 0 0 17.2l6.8-5.3zM24 11.2c3 0 5.6 1 7.7 3l5.8-5.8C34.1 5.2 29.5 4 24 4 16 4 9.2 8.6 5.8 15.4l6.8 5.3c1.6-5 6.1-9.5 11.4-9.5z" />
  </Svg>;
}

export default function GoogleSignIn({ onSignedIn }: {
  onSignedIn: (token: string, user: User) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const [handoff, setHandoff] = useState(false);
  const [code, setCode] = useState('');
  const processing = useRef(false);
  const callback = useRef(onSignedIn);
  useEffect(() => { callback.current = onSignedIn; }, [onSignedIn]);
  useEffect(() => {
    if (!waiting) return;
    const listener = AppState.addEventListener('change', state => { if (state === 'active') setWaiting(false); });
    const timeout = setTimeout(() => setWaiting(false), 10 * 60_000);
    return () => { listener.remove(); clearTimeout(timeout); };
  }, [waiting]);
  useEffect(() => {
    let active = true;
    async function receive(raw: string | null | undefined) {
      if (!raw || raw.split('?')[0].replace(/\/$/, '') !== returnUrl().split('?')[0].replace(/\/$/, '') || processing.current) return;
      processing.current = true;
      setBusy(true); setWaiting(false);
      try {
        const params = new URL(raw).searchParams;
        const pending = await SecureStore.getItemAsync(key);
        await SecureStore.deleteItemAsync(key);
        if (params.get('error')) throw new Error('Google sign-in was canceled or could not be completed.');
        const saved = pending ? JSON.parse(pending) as { verifier: string; expires: number } : null;
        if (!saved || saved.expires < Date.now() || !params.get('code')) throw new Error('Google sign-in expired. Try again.');
        const result = await exchangeCode(params.get('code')!, saved.verifier);
        if (active) callback.current(result.token, result.user);
      } catch (error) {
        if (active) { setWaiting(false); setError(error instanceof Error ? error.message : 'Google sign-in failed.'); }
      } finally { processing.current = false; if (active) setBusy(false); }
    }
    const subscription = Linking.addEventListener('url', event => void receive(event.url));
    void Linking.getInitialURL().then(receive).catch(() => undefined);
    return () => { active = false; subscription.remove(); };
  }, []);

  async function start() {
    if (busy || waiting) return;
    setBusy(true); setError('');
    try {
      const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/google', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isExpoGo ? { handoff: true } : { returnUrl: returnUrl() }) });
      const result = await response.json() as { verifier?: string; url?: string; error?: string };
      if (!response.ok || !result.verifier || !result.url) throw new Error(result.error || 'Google sign-in is unavailable.');
      await SecureStore.setItemAsync(key, JSON.stringify({ verifier: result.verifier, expires: Date.now() + 10 * 60_000 }));
      setHandoff(isExpoGo);
      setWaiting(true);
      await Linking.openURL(result.url);
    } catch (error) {
      setWaiting(false);
      setHandoff(false);
      await SecureStore.deleteItemAsync(key).catch(() => undefined);
      setError(error instanceof Error ? error.message : 'Could not open Google sign-in.');
    } finally { setBusy(false); }
  }
  async function finishHandoff() {
    if (busy || !code.trim()) return;
    setBusy(true); setError('');
    try {
      const raw = await SecureStore.getItemAsync(key);
      const saved = raw ? JSON.parse(raw) as { verifier: string; expires: number } : null;
      if (!saved || saved.expires < Date.now()) throw new Error('Google sign-in expired. Start again.');
      const result = await exchangeCode(code.trim(), saved.verifier);
      await SecureStore.deleteItemAsync(key).catch(() => undefined);
      setCode(''); setHandoff(false); callback.current(result.token, result.user);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Google sign-in failed.'); }
    finally { setBusy(false); }
  }

  async function cancelHandoff() {
    setHandoff(false); setWaiting(false); setCode(''); setError('');
    await SecureStore.deleteItemAsync(key).catch(() => undefined);
  }

  return <View style={s.group}>{handoff ? <>
    <Text style={s.hint}>After signing in on the web, copy the code and paste it here.</Text>
    <TextInput accessibilityLabel="Google sign-in code" value={code} onChangeText={setCode} placeholder="Paste sign-in code"
      autoCapitalize="none" autoCorrect={false} secureTextEntry style={s.input} />
    <Pressable accessibilityRole="button" disabled={busy || !code.trim()} onPress={() => void finishHandoff()} style={s.button}>
      <Text style={s.label}>{busy ? 'Signing in…' : 'Finish sign-in'}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={() => void cancelHandoff()} style={s.cancel}><Text style={s.label}>Cancel</Text></Pressable>
  </> : <Pressable accessibilityRole="button" accessibilityLabel="Continue with Google" disabled={busy || waiting}
    onPress={() => void start()} style={({ pressed }) => [s.button, pressed && s.pressed]}>
    {busy || waiting ? <ActivityIndicator color={theme.colors.ink} /> : <GoogleMark />}
    <Text style={s.label}>{waiting ? 'Waiting for Google…' : busy ? 'Opening Google…' : 'Continue with Google'}</Text>
  </Pressable>}{error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}</View>;
}
const s = StyleSheet.create({
  group: { gap: 8 },
  button: { minHeight: 50, borderRadius: 25, borderWidth: 1, borderColor: theme.colors.lineStrong,
    backgroundColor: theme.colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  pressed: { opacity: .75 }, label: { color: theme.colors.ink, fontSize: 16, fontWeight: '600' },
  hint: { color: theme.colors.muted, fontSize: 15, lineHeight: 21 },
  input: { minHeight: 48, borderWidth: 1, borderColor: theme.colors.lineStrong, borderRadius: 12,
    paddingHorizontal: 14, color: theme.colors.ink, backgroundColor: theme.colors.surface },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
