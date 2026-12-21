import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, FlatList, Modal, RefreshControl, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { api, ApiError, type HostNotification } from './api';
import Pressable from './IconInteraction';
import WorkspaceIcon from './WorkspaceIcon';
import { MotionReveal } from './WorkspaceMotion';
import { workspaceTheme } from './workspace-theme';
import type { useHostPush } from './host-push';

const { ink, muted, surface, line, accentText } = workspaceTheme.colors;
const ui = workspaceTheme.fonts.ui;

/** Refresh on foreground and periodically while active. No background polling. */
export function useHostNotifications(token: string | null) {
  const [notifications, setNotifications] = useState<HostNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadedToken, setLoadedToken] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const currentToken = useRef(token);

  const refresh = useCallback(async () => {
    if (!token) return;
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setRefreshing(true);
    try {
      const result = await api.notifications(token, next.signal);
      if (!next.signal.aborted && currentToken.current === token) {
        setNotifications(result.notifications); setUnreadCount(result.unreadCount); setError(null); setLoadedToken(token);
      }
    } catch (problem) {
      if (!next.signal.aborted && currentToken.current === token) {
        setError(problem instanceof ApiError && problem.status === 401
          ? 'Sign in again to see notifications.' : 'Could not load notifications. Please try again.');
      }
    } finally {
      if (!next.signal.aborted && currentToken.current === token) setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    currentToken.current = token;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setNotifications([]); setUnreadCount(0); setError(null); setRefreshing(false); setLoadedToken(null);
    });
    if (!token) return () => { active = false; };
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => { if (timer) clearInterval(timer); timer = undefined; };
    const start = () => {
      stop(); void refresh();
      timer = setInterval(() => { void refresh(); }, 45_000);
    };
    void Promise.resolve().then(() => { if (active && AppState.currentState === 'active') start(); });
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') start();
      else { stop(); controller.current?.abort(); setRefreshing(false); }
    });
    const push = Notifications.addNotificationReceivedListener(notification => {
      const id = notification.request.content.data?.notificationId;
      if (AppState.currentState === 'active' && typeof id === 'string' && id.startsWith('notice_')) void refresh();
    });
    return () => { active = false; stop(); listener.remove(); push.remove(); controller.current?.abort(); };
  }, [token, refresh]);

  const markRead = useCallback(async (selection: { id: string } | { all: true }) => {
    if (!token) return false;
    try {
      const result = await api.readNotifications(token, selection);
      if (currentToken.current !== token) return false;
      // Cancel any older poll before updating the visible read state.
      controller.current?.abort(); setRefreshing(false);
      const now = new Date().toISOString();
      setNotifications(items => items.map(item =>
        'all' in selection || item.id === selection.id ? { ...item, readAt: item.readAt || now } : item));
      setUnreadCount(result.unreadCount); setError(null);
      return true;
    } catch {
      if (currentToken.current === token) setError('Could not mark notifications as read. Please try again.');
      return false;
    }
  }, [token]);
  return { notifications, unreadCount, error, refreshing, loaded: Boolean(token && loadedToken === token), refresh, markRead };
}

function receivedLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export type NotificationAnchor = { x: number; y: number; width: number; height: number };

export function HostNotificationInbox({ visible, anchor, onClose, onOpen, inbox, push }: {
  visible: boolean; onClose: () => void; onOpen: (item: HostNotification) => void;
  anchor: NotificationAnchor | null;
  inbox: ReturnType<typeof useHostNotifications>;
  push: ReturnType<typeof useHostPush>;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const panelWidth = Math.min(360, Math.max(0, width - insets.left - insets.right - 24));
  const left = Math.max(insets.left + 12, Math.min(
    (anchor ? anchor.x + anchor.width : width - insets.right - 12) - panelWidth,
    width - insets.right - panelWidth - 12,
  ));
  const top = Math.max(insets.top + 8, (anchor ? anchor.y + anchor.height : insets.top + 48) + 6);
  const maxHeight = Math.max(100, Math.min(500, height - insets.bottom - top - 12));
  const { refresh } = inbox;
  useEffect(() => { if (visible) void refresh(); }, [visible, refresh]);
  return <Modal visible={visible} transparent animationType="none" statusBarTranslucent
    navigationBarTranslucent onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close notifications"
        onPress={onClose} style={StyleSheet.absoluteFill} />
      {visible && <MotionReveal style={[styles.panel, { top, left, width: panelWidth, maxHeight }]}>
      <View accessibilityViewIsModal style={styles.panelContent}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Notifications</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close notifications" onPress={onClose} style={styles.iconButton}>
          <WorkspaceIcon name="close" color={accentText} size={20} />
        </Pressable>
      </View>
      <FlatList data={inbox.notifications} keyExtractor={item => item.id}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={inbox.refreshing} onRefresh={() => void inbox.refresh()} />}
        ListHeaderComponent={<>
          {inbox.unreadCount > 0 && <Pressable accessibilityRole="button" onPress={() => void inbox.markRead({ all: true })} style={styles.readAll}>
            <Text style={styles.action}>Mark all as read</Text>
          </Pressable>}
          {inbox.error && <Text accessibilityRole="alert" style={styles.description}>{inbox.error}</Text>}
        </>}
        ListEmptyComponent={!inbox.refreshing && !inbox.error ? <Text style={styles.empty}>No guest responses yet.</Text> : undefined}
        ListFooterComponent={<View style={styles.alertSettings}>
          <View style={styles.alertRow}>
            <Text style={styles.action}>Phone alerts</Text>
            <Switch accessibilityLabel="Phone alerts" value={push.enabled} disabled={push.busy}
              onValueChange={() => void push.toggle()} trackColor={{ true: accentText }} />
          </View>
          {!!push.message && <Text accessibilityRole="alert" style={styles.description}>{push.message}</Text>}
          {push.message.includes('device settings') && <Pressable accessibilityRole="button" onPress={push.openSettings} style={styles.readAll}>
            <Text style={styles.action}>Open device settings</Text>
          </Pressable>}
        </View>}
        renderItem={({ item }) => {
          const response = item.status === 'yes' ? 'is going' : item.status === 'no' ? 'is not going' : 'might go';
          return <Pressable accessibilityRole="button"
            accessibilityLabel={`${item.guestName} ${response}, ${item.invitationTitle}${item.readAt ? '' : ', unread'}`}
            onPress={() => onOpen(item)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View style={[styles.dot, item.readAt && styles.readDot]} />
            <View style={styles.copy}>
              <Text style={styles.rowTitle}>{item.guestName} {response}</Text>
              <Text style={styles.description}>{item.invitationTitle}</Text>
              <Text style={styles.time}>{receivedLabel(item.createdAt)}</Text>
            </View>
            <WorkspaceIcon name="chevron" color={muted} size={18} />
          </Pressable>;
        }} />
      </View>
      </MotionReveal>}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  panel: { position: 'absolute', backgroundColor: surface, borderColor: line, borderWidth: 1,
    borderRadius: 20, shadowColor: ink, shadowOpacity: .18, shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 }, elevation: 12 },
  panelContent: { flexShrink: 1, borderRadius: 20, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: line },
  iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  title: { color: ink, fontFamily: workspaceTheme.fonts.display, fontSize: 21, fontWeight: '600' },
  content: { paddingHorizontal: 14, paddingVertical: 8 },
  alertSettings: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line, marginTop: 4 },
  alertRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  description: { color: muted, fontFamily: ui, fontSize: 15, lineHeight: 21 },
  readAll: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  action: { color: accentText, fontFamily: ui, fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 15,
    borderRadius: 15, borderWidth: 1, borderColor: line, backgroundColor: surface, marginBottom: 8 },
  pressed: { opacity: .75 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: accentText },
  readDot: { backgroundColor: 'transparent' },
  copy: { flex: 1, gap: 3 },
  rowTitle: { color: ink, fontFamily: ui, fontSize: 16, fontWeight: '600' },
  time: { color: muted, fontFamily: ui, fontSize: 12 },
  empty: { color: muted, fontFamily: ui, fontSize: 15, paddingVertical: 12, textAlign: 'center' },
});
