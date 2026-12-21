import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import GatherlyLoading from './GatherlyLoading';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { api, apiOrigin, saveToken, type User } from './api';
import InlineFeedback from './InlineFeedback';
import GuestQuickSetup, { type GuestSetupInput } from './GuestQuickSetup';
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

// Hide the web auth provider in the iOS guest flow; the navigation guard also blocks it.
const iosAuthStyle = `(() => {
  const install = () => {
    if (!document.head || document.getElementById('gatherly-ios-auth-style')) return;
    const style = document.createElement('style');
    style.id = 'gatherly-ios-auth-style';
    style.textContent = '.auth-google, a[href*="/api/auth/google"], .auth-card .auth-divider { display: none !important; }';
    document.head.appendChild(style);
  };
  install();
  if (!document.head) new MutationObserver(install).observe(document, {childList:true, subtree:true});
})(); true;`;

/** Reuse the web's anonymous draft credentials and personal guest links. */
export default function GuestCreation({ design, onClose, onSignedIn }: {
  design?: string; onClose: () => void; onSignedIn: (token: string, user: User) => void;
}) {
  const origin = apiOrigin();
  const web = useRef<WebView<unknown>>(null);
  const canGoBack = useRef(false);
  const editing = useRef(false);
  const exchanging = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ id: string; title: string } | null>(null);
  const validId = (id: unknown): id is string => typeof id === 'string' &&
    /^inv_(?:[a-f0-9]{32}|[a-z0-9]{8})$/i.test(id);
  const source = useMemo(() => ({ uri: draftId
    ? `${origin}/app/i/${encodeURIComponent(draftId)}`
    : origin + '/create' + (design ? '?design=' + encodeURIComponent(design) : '') }), [origin, design, draftId]);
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
      const data = JSON.parse(event.nativeEvent.data) as { type?: string; token?: unknown; id?: unknown; title?: unknown; error?: unknown };
      if (data.type === 'guest-ready') {
        setPending(validId(data.id) ? { id: data.id, title: typeof data.title === 'string' ? data.title : 'Untitled invitation' } : null);
        setConnected(true); setError(''); return;
      }
      if (data.type === 'guest-create-error') {
        setBusy(false); setError(typeof data.error === 'string' ? data.error : 'Could not create the draft.'); return;
      }
      if (data.type === 'guest-discarded') {
        setBusy(false); setConnected(false); setPending(null); setError(''); setAttempt(n => n + 1); return;
      }
      if (data.type === 'draft-created' && validId(data.id)) {
        setBusy(false); setConnected(true); setPending(null); setError('');
        setDraftId(data.id);
        setLoading(true);
        return;
      }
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
  // The WebView owns the HttpOnly draft cookie. Make requests inside it so the
  // subsequent web editor can access the same draft on iOS and Android.
  function requestFromWeb(script: string) {
    web.current?.injectJavaScript(`(async () => {
      const send = (data) => window.ReactNativeWebView?.postMessage(JSON.stringify(data));
      if (location.origin !== ${JSON.stringify(origin)} || location.pathname !== '/create') return;
      try { ${script} } catch (error) {
        send({type:'guest-create-error', error: error instanceof Error ? error.message : 'Could not complete the request.'});
      }
    })(); true;`);
  }
  function createDraft(input: GuestSetupInput) {
    if (!connected || busy || pending) return;
    setBusy(true); setError('');
    requestFromWeb(`
      const response = await fetch('/api/invitations', {method:'POST', credentials:'same-origin',
        headers:{'Content-Type':'application/json'}, body:${JSON.stringify(JSON.stringify(input))}});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.invitation?.id) throw new Error(data?.error || 'Could not create the draft.');
      send({type:'draft-created', id:data.invitation.id});
    `);
  }
  function discardPending() {
    if (!pending || busy) return;
    Alert.alert('Discard this draft?', 'This permanently deletes the draft.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => {
        setBusy(true); setError('');
        requestFromWeb(`
          const response = await fetch('/api/invitations/' + encodeURIComponent(${JSON.stringify(pending.id)}),
            {method:'DELETE', credentials:'same-origin'});
          const data = await response.json().catch(() => null);
          if (!response.ok) throw new Error(data?.error || 'Could not discard the draft.');
          send({type:'guest-discarded'});
        `);
      } },
    ]);
  }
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
    {!draftId && (pending ? <View style={s.pending}>
      <Text accessibilityRole="header" style={s.pendingTitle}>Continue your draft?</Text>
      <Text style={s.pendingCopy}>{pending.title} is saved on this device.</Text>
      {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
      <Pressable accessibilityRole="button" disabled={busy} style={s.pendingPrimary} onPress={() => {
        setLoading(true); setDraftId(pending.id); setPending(null);
      }}><Text style={s.pendingPrimaryText}>Continue this draft</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={busy} style={s.close} onPress={discardPending}>
        <Text style={s.closeText}>{busy ? 'Discarding…' : 'Discard and start fresh'}</Text>
      </Pressable>
    </View> : <GuestQuickSetup initialDesign={design} busy={busy} connected={connected} error={error}
      onCreate={createDraft} onRetryConnection={() => { setError(''); setConnected(false); setAttempt(n => n + 1); }} />)}
    {draftId && error ? <View style={s.root}><InlineFeedback tone="error">{error}</InlineFeedback>
      <Pressable accessibilityRole="button" onPress={() => { setError(''); setLoading(true); setAttempt(n => n + 1); }} style={s.retry}><Text>Try again</Text></Pressable>
    </View> : <View pointerEvents={draftId ? 'auto' : 'none'} accessibilityElementsHidden={!draftId}
      importantForAccessibility={draftId ? 'auto' : 'no-hide-descendants'} style={draftId ? s.root : s.bootstrap}>
      <WebView<unknown> key={attempt} ref={web}
      source={source}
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
      injectedJavaScriptBeforeContentLoaded={Platform.OS === 'ios' ? iosAuthStyle : undefined}
      injectedJavaScript={handoff} onMessage={event => void message(event)}
      onLoadEnd={() => {
        if (draftId) { setLoading(false); return; }
        requestFromWeb(`
          const link = document.querySelector('a[href^="/app/i/"]');
          const heading = document.getElementById('pending-draft-title');
          const id = heading && link ? link.getAttribute('href')?.split('/').pop() : null;
          const title = heading?.parentElement?.querySelector('strong')?.textContent;
          send({type:'guest-ready', id, title});
        `);
      }}
      onError={() => { setLoading(false); setBusy(false); setConnected(false); setError('Could not connect to Gatherly. Try again.'); }}
      javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} mixedContentMode="never"
      allowsBackForwardNavigationGestures={false} />
    </View>}
    {draftId && loading && !error ? <View pointerEvents="none" style={s.loading}><GatherlyLoading label="Loading invitation creation" /></View> : null}
  </View>;
}
const s = StyleSheet.create({ root: { flex: 1, backgroundColor: theme.colors.paper },
  bootstrap: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  pending: { padding: 20, gap: 14 }, pendingTitle: { color: theme.colors.ink, fontSize: 26, fontWeight: '600' },
  pendingCopy: { color: theme.colors.muted, fontSize: 16, lineHeight: 23 },
  pendingPrimary: { minHeight: 50, backgroundColor: theme.colors.ink, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  pendingPrimaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  header: { minHeight: 48, paddingHorizontal: 16, alignItems: 'flex-end', justifyContent: 'center' },
  close: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  closeText: { color: theme.colors.accentText, fontSize: 16, fontWeight: '600' },
  retry: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  loading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: theme.colors.paper, alignItems: 'center', justifyContent: 'center' } });
