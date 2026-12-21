import { fetchWithDeadline } from './fetch-with-deadline';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { apiOrigin, saveToken, type User } from './api';
import InlineFeedback from './InlineFeedback';
import { queueWelcome } from './whats-new-state';

export default function AppleSignIn({ onSignedIn }: { onSignedIn: (token: string, user: User) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Expo Go has its own bundle ID and cannot authenticate for the Gatherly audience.
  if (Platform.OS !== 'ios' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;

  async function signIn() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/apple', { method: 'POST' });
      const challenge = await response.json() as { nonce?: string; challenge?: string };
      if (!response.ok || !challenge.nonce || !challenge.challenge) throw new Error('Apple sign-in is unavailable.');
      const credential = await AppleAuthentication.signInAsync({
        nonce: challenge.nonce,
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!credential.authorizationCode) throw new Error('Apple did not return a sign-in code.');
      const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
      const exchange = await fetchWithDeadline(apiOrigin() + '/api/mobile/apple/exchange', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: credential.authorizationCode, challenge: challenge.challenge, name }),
      });
      const result = await exchange.json() as { token?: string; user?: User; newAccount?: boolean; error?: string };
      if (!exchange.ok || !result.token || !result.user) throw new Error(result.error || 'Apple sign-in failed.');
      if (result.newAccount) await queueWelcome(result.user.id);
      await saveToken(result.token);
      onSignedIn(result.token, result.user);
    } catch (problem) {
      if (!(problem && typeof problem === 'object' && 'code' in problem && problem.code === 'ERR_REQUEST_CANCELED')) {
        setError(problem instanceof Error ? problem.message : 'Apple sign-in failed.');
      }
    } finally { setBusy(false); }
  }

  return <View style={s.group}>
    <AppleAuthentication.AppleAuthenticationButton
      buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
      buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
      cornerRadius={25} style={s.button} onPress={() => void signIn()} />
    {error ? <InlineFeedback tone="error">{error}</InlineFeedback> : null}
  </View>;
}
const s = StyleSheet.create({ group: { gap: 8 }, button: { width: '100%', height: 50 } });
