import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { apiOrigin } from './api';
import type { BackdropStyle, CardStyle, EnvelopeStyle } from './designer-api';

type GalleryEntry = { slug: string; name?: string; category?: string; newTemplate?: boolean; card: CardStyle; envelope: EnvelopeStyle; backdrop?: BackdropStyle };
type Props = {
  mode: 'card' | 'envelope' | 'opening' | 'gallery';
  width: number; height: number; designSlug?: string; card?: CardStyle; envelope?: EnvelopeStyle;
  host?: string; recipient?: string; backdrop?: BackdropStyle; reduced?: boolean;
  catalog?: GalleryEntry[]; selected?: string; side?: 'card' | 'envelope';
  revision?: number; onStatus?: (status: 'loading' | 'ready' | 'fallback') => void;
  onSelectLayer?: (id: string) => void; onSelectDesign?: (id: string) => void;
  onScroll?: WebViewProps['onScroll'];
  fallback: ReactNode;
};

/** Only pass authenticated assets to the renderer when they belong to the API origin. */
function prepareCard(card: CardStyle | undefined, origin: string) {
  if (!card) return {};
  const { photoSource, portraitSource, ...clean } = card;
  function asset(source: CardStyle['photoSource']) {
    if (!source) return undefined;
    try {
      const url = new URL(source.uri);
        if (url.origin !== origin || !/^\/api\/mobile\/invitations\/[^/]+\/design\/assets\/(photo|portrait|backdrop)$/.test(url.pathname)
        || url.search || url.hash || !source.headers.Authorization.startsWith('Bearer ')) return undefined;
      return { uri: url.pathname, token: source.headers.Authorization.slice(7) };
    } catch { return undefined; }
  }
  return { card: clean, photo: asset(photoSource), portrait: asset(portraitSource) };
}

function prepareBackdrop(backdrop: BackdropStyle | undefined, origin: string) {
  if (!backdrop) return undefined;
  const { imageSource, ...clean } = backdrop;
  if (!imageSource) return clean;
  try {
    const url = new URL(imageSource.uri);
    if (url.origin === origin && /^\/api\/mobile\/invitations\/[A-Za-z0-9_-]+\/design\/assets\/backdrop$/.test(url.pathname)
      && !url.search && !url.hash && imageSource.headers.Authorization.startsWith('Bearer ')) {
      return { ...clean, image: { uri: url.pathname, token: imageSource.headers.Authorization.slice(7) } };
    }
  } catch { /* Ignore invalid preview sources. */ }
  return clean;
}

function scriptJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function allowedPage(url: string, origin: string) {
  try {
    const parsed = new URL(url);
    return parsed.origin === origin && /^\/mobile-stationery-preview\/?$/.test(parsed.pathname) && !parsed.search && !parsed.hash;
  } catch { return false; }
}

function Renderer(props: Props & { origin: string }) {
  const { origin, width, height, fallback, onSelectLayer, onSelectDesign, onStatus, revision } = props;
  const web = useRef<WebView<unknown>>(null);
  const [ready, setReady] = useState(false);
  const [painted, setPainted] = useState(false);
  const [failed, setFailed] = useState(false);
  const json = useMemo(() => scriptJson({
    mode: props.mode, designSlug: props.designSlug, ...prepareCard(props.card, origin),
    envelope: props.envelope, host: props.host, recipient: props.recipient, backdrop: prepareBackdrop(props.backdrop, origin),
    reduced: props.reduced, selected: props.selected, side: props.side,
    catalog: props.catalog?.map(entry => ({ slug: entry.slug, name: entry.name, category: entry.category,
      newTemplate: entry.newTemplate, ...prepareCard(entry.card, origin), envelope: entry.envelope, backdrop: prepareBackdrop(entry.backdrop, origin) })),
  }), [props.mode, props.designSlug, props.card, props.envelope, props.host, props.recipient,
    props.backdrop, props.reduced, props.selected, props.side, props.catalog, origin]);

  useEffect(() => {
    onStatus?.(failed ? 'fallback' : painted ? 'ready' : 'loading');
  }, [painted, failed, onStatus]);
  useEffect(() => {
    if (painted || failed) return;
    const timer = setTimeout(() => setFailed(true), 15000);
    return () => clearTimeout(timer);
  }, [painted, failed]);
  useEffect(() => {
    if (ready && !failed) web.current?.injectJavaScript(
      'if (typeof window.gatherlyRender === "function") window.gatherlyRender(' + json + '); true;'
    );
  }, [ready, failed, json, revision]);

  function message(event: WebViewMessageEvent) {
    if (!allowedPage(event.nativeEvent.url, origin)) return;
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type?: string; id?: unknown };
      if (data.type === 'ready') setReady(true);
      if (data.type === 'rendered') setPainted(true);
      if (data.type === 'select-layer' && typeof data.id === 'string') onSelectLayer?.(data.id);
      if (data.type === 'select-design' && typeof data.id === 'string') onSelectDesign?.(data.id);
    } catch { /* Ignore messages outside the bridge contract. */ }
  }

  return <View style={{ width, height, overflow: 'hidden' }}>
    {!painted && !failed && <PreviewPlaceholder gallery={props.mode === 'gallery'} />}
    {failed && <View style={styles.fallback}>{fallback}</View>}
    {failed && <View pointerEvents="none" style={styles.notice}>
      <Text style={styles.noticeText}>Basic preview</Text>
    </View>}
    {!failed && <WebView<unknown> ref={web} source={{ uri: origin + '/mobile-stationery-preview' }}
      style={[StyleSheet.absoluteFill, { backgroundColor: 'transparent', opacity: painted ? 1 : 0 }]}
      originWhitelist={['*']} onShouldStartLoadWithRequest={request => allowedPage(request.url, origin)}
      onMessage={message} onError={() => setFailed(true)} onHttpError={() => setFailed(true)}
      onScroll={props.onScroll}
      javaScriptEnabled domStorageEnabled={false} scrollEnabled={props.mode === 'gallery'}
      setSupportMultipleWindows={false} mixedContentMode="never" allowsBackForwardNavigationGestures={false}
      showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} />}
  </View>;
}

function PreviewPlaceholder({ gallery }: { gallery: boolean }) {
  return <View accessibilityLabel="Loading preview" style={gallery ? styles.placeholderGrid : styles.placeholderCenter}>
    {Array.from({ length: gallery ? 6 : 1 }, (_, index) =>
      <View key={index} style={gallery ? styles.placeholderTile : styles.placeholderCard}>
        {gallery && <><View style={styles.placeholderArt} /><View style={styles.placeholderLine} /></>}
      </View>)}
  </View>;
}

export default function WebStationeryPreview(props: Props) {
  let origin: string;
  try { origin = apiOrigin(); } catch { return <Unavailable {...props} />; }
  return <Renderer key={origin} {...props} origin={origin} />;
}

function Unavailable({ width, height, fallback, onStatus }: Props) {
  useEffect(() => { onStatus?.('fallback'); }, [onStatus]);
  return <View style={{ width, height }}>
    <View style={styles.fallback}>{fallback}</View>
    <View pointerEvents="none" style={styles.notice}><Text style={styles.noticeText}>Basic preview</Text></View>
  </View>;
}

const styles = StyleSheet.create({
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  placeholderGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 8 },
  placeholderTile: { width: '47%', padding: 8, borderRadius: 12, backgroundColor: '#faf8f4', gap: 8 },
  placeholderArt: { aspectRatio: 1 / 1.4, backgroundColor: '#e9e1d5', borderRadius: 5 },
  placeholderLine: { width: '60%', height: 12, backgroundColor: '#e9e1d5', borderRadius: 4 },
  placeholderCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  placeholderCard: { height: '80%', aspectRatio: 1 / 1.4, maxWidth: '90%', backgroundColor: '#e9e1d5', borderRadius: 5 },
  notice: { position: 'absolute', top: 2, right: 2, backgroundColor: '#29251f', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 3 },
  noticeText: { color: '#fffaf2', fontSize: 10 },
});
