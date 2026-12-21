import * as SecureStore from 'expo-secure-store';

export type WhatsNewState = { readId: string | null; welcomePending: boolean };
const key = (id: string) => 'gatherly.whats-new.account.v1.' + id.replace(/[^A-Za-z0-9._-]/g, '_');

export async function readWhatsNew(id: string): Promise<WhatsNewState> {
  const raw = await SecureStore.getItemAsync(key(id));
  if (!raw) {
    const legacyReadId = await SecureStore.getItemAsync('gatherly.whats-new.read.v1');
    return { readId: legacyReadId, welcomePending: false };
  }
  try {
    const state = JSON.parse(raw) as Partial<WhatsNewState>;
    return { readId: typeof state.readId === 'string' ? state.readId : null, welcomePending: state.welcomePending === true };
  } catch { return { readId: null, welcomePending: false }; }
}

export function saveWhatsNew(id: string, state: WhatsNewState) {
  return SecureStore.setItemAsync(key(id), JSON.stringify(state)).catch(() => undefined);
}

/** Called only after a successful new-account registration. */
export function queueWelcome(id: string) {
  return saveWhatsNew(id, { readId: null, welcomePending: true });
}
