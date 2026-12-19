import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { api } from './api';

const key = 'gatherly.host.push';
type Registration = { userId: string; device: string; removalKey: string; pendingRemoval?: boolean };
let operations: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = operations.then(work, work);
  operations = next.catch(() => undefined);
  return next;
}

Notifications.setNotificationHandler({
  handleNotification: async notification => {
    // RSVP alerts use the in-app floating banner while Gatherly is open.
    const data = notification.request.content.data;
    const isRsvp = typeof data?.notificationId === 'string' && data.notificationId.startsWith('notice_');
    return {
      shouldShowBanner: !isRsvp, shouldShowList: !isRsvp,
      shouldPlaySound: !isRsvp, shouldSetBadge: false,
    };
  },
});

async function savedRegistration(): Promise<Registration | null> {
  try {
    const value = await SecureStore.getItemAsync(key);
    return value ? JSON.parse(value) as Registration : null;
  } catch { return null; }
}

async function removeRegistration() {
  const saved = await savedRegistration();
  if (!saved) return;
  // Keep the removal key until the server confirms, even if the session expires.
  await SecureStore.setItemAsync(key, JSON.stringify({ ...saved, pendingRemoval: true }));
  await api.pushDevice(null, saved.device, saved.removalKey);
  await SecureStore.deleteItemAsync(key);
}
export function unregisterHostPush() {
  return serial(removeRegistration).catch(() => undefined);
}

async function register(token: string, userId: string, ask: boolean) {
  if (Platform.OS === 'web' || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    throw new Error('Phone alerts require a Gatherly development or store build.');
  }
  const projectId = Constants.easConfig?.projectId
    ?? Constants.expoConfig?.extra?.eas?.projectId
    ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (!projectId) throw new Error('Phone alerts are not configured for this build yet.');
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('guest-responses', {
      name: 'Guest responses', importance: AndroidImportance.DEFAULT,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    throw new Error(permission.canAskAgain ? 'Allow notifications to receive phone alerts.'
      : 'Notifications are disabled. Enable them in your device settings.');
  }
  const { data: device } = await Notifications.getExpoPushTokenAsync({ projectId });
  const previous = await savedRegistration();
  const result = await api.pushDevice(token, device);
  if (!result.removalKey) throw new Error('Could not register phone alerts.');
  if (previous && previous.device !== device) {
    await api.pushDevice(null, previous.device, previous.removalKey).catch(() => undefined);
  }
  try {
    await SecureStore.setItemAsync(key, JSON.stringify({ userId, device, removalKey: result.removalKey }));
  } catch (error) {
    await api.pushDevice(null, device, result.removalKey).catch(() => undefined);
    throw error;
  }
}

export function useHostPush(token: string | null, userId?: string) {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    void serial(async () => {
      const saved = await savedRegistration();
      if (!active) return;
      if (saved && (saved.pendingRemoval || (userId && saved.userId !== userId))) {
        await removeRegistration().catch(() => undefined);
      }
      const matching = Boolean(token && userId && saved?.userId === userId && !saved.pendingRemoval);
      setEnabled(matching); setMessage('');
      if (!token || !userId || !matching) return;
      // Refresh the token and account association without prompting again.
      await register(token, userId, false).catch(() => undefined);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [token, userId]);
  useEffect(() => {
    const retry = () => {
      void serial(async () => {
        if ((await savedRegistration())?.pendingRemoval) await removeRegistration();
      }).catch(() => undefined);
    };
    const listener = AppState.addEventListener('change', state => { if (state === 'active') retry(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') retry(); }, 60_000);
    return () => { listener.remove(); clearInterval(timer); };
  }, []);
  const toggle = useCallback(async () => {
    if (!token || !userId || busy) return;
    setBusy(true); setMessage('');
    try {
      await serial(async () => {
        if (enabled) { await removeRegistration(); setEnabled(false); }
        else { await register(token, userId, true); setEnabled(true); }
      });
    } catch (error) {
      if ((await savedRegistration())?.pendingRemoval) setEnabled(false);
      setMessage(error instanceof Error ? error.message : 'Could not update phone alerts.');
    } finally { setBusy(false); }
  }, [token, userId, busy, enabled]);
  return { enabled, busy, message, toggle, openSettings: () => void Linking.openSettings().catch(() => undefined) };
}

export function usePushResponse(onOpen: (id: string, notificationId: string) => void, userId?: string) {
  useEffect(() => {
    if (!userId) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      const data = response?.notification.request.content.data;
      if (data?.userId !== userId) {
        if (data?.notificationId) void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
        return;
      }
      if (typeof data?.invitationId === 'string' && /^inv_[a-zA-Z0-9_-]+$/.test(data.invitationId)
          && typeof data.notificationId === 'string' && /^notice_[0-9a-f-]{36}$/.test(data.notificationId)) {
        onOpen(data.invitationId, data.notificationId);
        void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
      }
    };
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => undefined);
    const listener = Notifications.addNotificationResponseReceivedListener(open);
    return () => listener.remove();
  }, [onOpen, userId]);
}
