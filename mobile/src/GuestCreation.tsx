import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { api, apiOrigin, saveToken, type User } from './api';
import InlineFeedback from './InlineFeedback';
import { workspaceTheme as theme } from './workspace-theme';

// Run only inside the trusted Gatherly WebView. The web flow owns the draft cookie.
const handoff = `(() => {
  if (location.pathname === '/signin' || location.pathname === '/signup') sessionStorage.setItem('gatherlyGuestAuth', '1');
  if (window.__gatherlyHandoffTimer) return;
  window.__gatherlyHandoffTimer = setInterval(async () => {
    if (location.pathname === '/signin' || location.pathname === '/signup') sessionStorage.setItem('gatherlyGuestAuth', '1');
    if (!sessionStorage.getItem('gatherlyGuestAuth') || !location.pathname.startsWith('/app')) return;
    try {
      const response = await fetch('/api/mobile/web-session', {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json'}, body:'{}'});
      if (!response.ok) return;
      const data = await response.json();
      if (data.token && window.ReactNativeWebView) {
        clearInterval(window.__gatherlyHandoffTimer);
        sessionStorage.removeItem('gatherlyGuestAuth');
        window.ReactNativeWebView.postMessage(JSON.stringify({type:'guest-session', token:data.token}));
      }
    } catch (_) {}
  }, 2500);
})(); true;`;

/** Reuse the web's anonymous draft credentials and personal guest links. */
export default function GuestCreation({ design, onClose, onSignedIn }: {
  design?: string; onClose: () => void; onSignedIn: (token: string, user: User) => void;
}) {
  const origin = apiOrigin();
  const web = useRef<WebView>(null);
  const canGoBack = useRef(false);
  const editing = useRef(false);
  const exchanging = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const leave = useCallback(() => {
    if (canGoBack.current) web.current?.goBack();
    else onClose();
  }, [onClose]);
  function allowed(url: string) {
    try {
      const parsed = new URL(url);
      return parsed.origin === origin && (/^\/(create|signin|signup|verify|reset)(\/|$)/.test(parsed.pathname) ||
        /^\/app(?:\/i\/[^/]+(?:\/(?:edit|guests))?)?\/?$/.test(parsed.pathname) || /^\/i\/[^/]+\/?$/.test(parsed.pathname));
    } catch { return false; }
  }
  async function message(event: WebViewMessageEvent) {
    if (!allowed(event.nativeEvent.url) || exchanging.current) return;
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type?: string; token?: unknown };
      if (data.type !== 'guest-session' || typeof data.token !== 'string') return;
      exchanging.current = true;
      const result = await api.session(data.token);
      await saveToken(data.token);
      onSignedIn(data.token, result.user);
    } catch {
      exchanging.current = false;
      Alert.alert('Sign-in could not be restored', 'Your web draft remains available. Please sign in again to continue.');
    }
  }
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => listener.remove();
  }, [leave]);
  return <View style={s.root}>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close guest editor" onPress={() => {
        if (!editing.current) { onClose(); return; }
        Alert.alert('Close the editor?', 'Make sure your card changes have been saved first.', [
          { text: 'Keep editing', style: 'cancel' }, { text: 'Close', onPress: onClose },
        ]);
      }} style={s.close}>
        <Text style={s.closeText}>Done</Text>
      </Pressable>
    </View>
    {error ? <View style={s.root}><InlineFeedback tone="error">{error}</InlineFeedback>
      <Pressable accessibilityRole="button" onPress={() => { setError(''); setLoading(true); setAttempt(n => n + 1); }} style={s.retry}><Text>Try again</Text></Pressable>
    </View> : <WebView key={attempt} ref={web}
      source={{ uri: origin + '/create' + (design ? '?design=' + encodeURIComponent(design) : '') }}
      originWhitelist={['*']} onShouldStartLoadWithRequest={request => {
        try {
          const url = new URL(request.url);
          if (url.origin === origin && url.pathname.startsWith('/api/auth/google')) {
            Alert.alert('Use email sign-in', 'To keep this draft, sign in with your email in the guest editor.');
            return false;
          }
        } catch { return false; }
        return allowed(request.url);
      }}
      onNavigationStateChange={state => {
        canGoBack.current = state.canGoBack;
        try { editing.current = new URL(state.url).pathname.endsWith('/edit'); } catch { editing.current = false; }
      }}
      injectedJavaScript={handoff} onMessage={event => void message(event)}
      onLoadEnd={() => setLoading(false)} onError={() => { setLoading(false); setError('Could not load guest creation. Close and try again.'); }}
      javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} mixedContentMode="never"
      allowsBackForwardNavigationGestures={false} />}
    {loading && !error ? <View pointerEvents="none" style={s.loading}><ActivityIndicator color={theme.colors.accentText} /></View> : null}
  </View>;
}
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: theme.colors.paper },
  header: { minHeight: 48, paddingHorizontal: 16, alignItems: 'flex-end', justifyContent: 'center' },
  close: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  closeText: { color: theme.colors.accentText, fontSize: 16, fontWeight: '600' },
  retry: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  loading: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' } });
