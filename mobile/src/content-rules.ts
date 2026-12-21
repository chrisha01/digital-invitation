import { fetchWithDeadline } from './fetch-with-deadline';
import { Alert, Linking } from 'react-native';
import { apiOrigin } from './api';

/** Ask before publishing. The server records the version for this account. */
export async function ensureContentRules(token: string): Promise<boolean> {
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json' };
  const response = await fetchWithDeadline(apiOrigin() + '/api/content-rules', { headers });
  const state = await response.json().catch(() => null) as { version?: string; accepted?: boolean; error?: string } | null;
  if (!response.ok || !state?.version) throw new Error(state?.error || 'Could not load content rules.');
  if (state.accepted) return true;
  const accepted = await new Promise<boolean>(resolve => {
    let reading = false;
    const ask = () => Alert.alert('Before you share',
      'Keep Gatherly respectful. Do not share abusive, hateful, sexually explicit, exploitative, illegal or privacy-violating content.', [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Read terms', onPress: () => {
          reading = true;
          void Linking.openURL(apiOrigin() + '/terms').catch(() => undefined).finally(() => { reading = false; ask(); });
        } },
        { text: 'Accept', onPress: () => resolve(true) },
      ], { cancelable: true, onDismiss: () => { if (!reading) resolve(false); } });
    ask();
  });
  if (!accepted) return false;
  const saved = await fetchWithDeadline(apiOrigin() + '/api/content-rules', { method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: state.version, accepted: true }),
  });
  const result = await saved.json().catch(() => null) as { error?: string } | null;
  if (!saved.ok) throw new Error(result?.error || 'Could not save content rules acceptance.');
  return true;
}
