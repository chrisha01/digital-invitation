import InlineFeedback from './InlineFeedback';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { apiOrigin } from './api';
import { workspaceTheme as theme } from './workspace-theme';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';

/** The app hosts the same editor and preview used on the web. */
export default function EventPageEditor({ id, token, onBack, onExpired, onGuests }: {
  id: string; token: string; onBack: () => void; onExpired: () => void; onGuests: () => void;
}) {
  const origin = apiOrigin();
  const sessionPath = '/api/mobile/event-page-editor-session/' + encodeURIComponent(id);
  const editorPath = '/mobile-event-page-editor/' + encodeURIComponent(id);
  const source = useMemo(() => ({ uri: origin + sessionPath, headers: { Authorization: 'Bearer ' + token } }),
    [origin, sessionPath, token]);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const status = useRef({ dirty: false, busy: false });

  const leave = useCallback((destination = onBack) => {
    if (!status.current.dirty && !status.current.busy) { destination(); return; }
    Alert.alert('Leave the editor?', 'Some changes may still be saving. Stay to make sure your draft is saved.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Leave', onPress: destination },
    ]);
  }, [onBack]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => listener.remove();
  }, [leave]);

  function allowed(url: string) {
    try {
      const parsed = new URL(url);
      return parsed.origin === origin && !parsed.search && !parsed.hash &&
        (parsed.pathname === sessionPath || parsed.pathname === editorPath);
    } catch { return false; }
  }
  function message(event: WebViewMessageEvent) {
    if (!allowed(event.nativeEvent.url)) return;
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type?: string; dirty?: boolean; busy?: boolean };
      if (data.type === 'editor-state') status.current = { dirty: data.dirty === true, busy: data.busy === true };
      if (data.type === 'open-guests') leave(onGuests);
    } catch { /* Ignore messages outside the editor contract. */ }
  }
  function navigate(url: string) {
    if (allowed(url)) return true;
    // Published pages can be opened in the system browser without sharing the WebView session.
    try {
      const parsed = new URL(url);
      if (parsed.origin === origin && parsed.pathname === '/event-page/' + encodeURIComponent(id) && !parsed.search) {
        void Linking.openURL(parsed.href).catch(() => Alert.alert('Could not open the live page.'));
      }
    } catch { /* Block other navigation in the embedded editor. */ }
    return false;
  }
  function retry() { status.current = { dirty: false, busy: false }; setError(''); setLoading(true); setAttempt(n => n + 1); }
  return <FloatingBackFrame label="Invitation" onBack={() => leave()}>{onScroll => <View style={s.root}>
    <View style={[s.header, floatingBackSpacing]}>
      <Text accessibilityRole="header" style={s.title}>Event Page editor</Text>
    </View>
    {error ? <View style={s.center}>
      <InlineFeedback tone="error">{error}</InlineFeedback>
      <Pressable accessibilityRole="button" onPress={retry} style={s.back}><Text style={s.link}>Try again</Text></Pressable>
    </View> : <View style={s.root}>
      <WebView key={attempt} source={source} incognito originWhitelist={['*']} onScroll={onScroll}
        onShouldStartLoadWithRequest={request => navigate(request.url)} onMessage={message}
        onLoadEnd={() => setLoading(false)} onError={() => { setLoading(false); setError('Could not load the Event Page editor. Check your connection and try again.'); }}
        onHttpError={event => {
          if (event.nativeEvent.statusCode === 401) { onExpired(); return; }
          setLoading(false); setError('The Event Page editor is unavailable. Check your plan or try again.');
        }}
        javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false}
        mixedContentMode="never" allowsBackForwardNavigationGestures={false} />
      {loading ? <View pointerEvents="none" style={s.loading}><ActivityIndicator color={theme.colors.accentText} accessibilityLabel="Loading Event Page editor" /></View> : null}
    </View>}
  </View>}</FloatingBackFrame>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.paper },
  header: { paddingHorizontal: 18, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.line },
  back: { minHeight: 48, justifyContent: 'center' },
  link: { color: theme.colors.accentText, fontFamily: theme.fonts.ui, fontWeight: '600', fontSize: 15 },
  title: { flex: 1, color: theme.colors.ink, fontFamily: theme.fonts.display, fontSize: 20, fontWeight: '600' },
  center: { flex: 1, padding: 24, gap: 12, justifyContent: 'center', alignItems: 'center' },
  loading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' },
  error: { color: theme.colors.danger, fontFamily: theme.fonts.ui, fontSize: 16, textAlign: 'center' },
});
