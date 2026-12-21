import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { workspaceTheme as theme } from './workspace-theme';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ContentSkeleton } from './WorkspaceMotion';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { apiOrigin, ApiError } from './api';
import { eventPagePalette, type EventPagePalette } from './event-page-palette';
import WorkspaceIcon from './WorkspaceIcon';
import ModerationActions from './ModerationActions';

type Item = { title?: string; text?: string; time?: string; url?: string; image?: string };
type Page = {
  id: string; title: string; description: string; host: string; area: string;
  startsAt: string | null; timeZone: string; background: string;
  sections: { key: string; title: string; items: Item[] }[];
};

function displayTime(value: string | null | undefined, timeZone: string) {
  if (!value) return '';
  if (!/^\d{4}-\d\d-\d\dT/.test(value)) return value;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(date);
  }
}

/** Small, decorative linework keeps the chosen theme visible at phone size. */
function Ornament({ palette }: { palette: EventPagePalette }) {
  const paths: Record<EventPagePalette['motif'], string> = {
    arch: 'M8 70V43a30 30 0 0 1 60 0v27 M16 70V43a22 22 0 0 1 44 0v27 M24 70V43a14 14 0 0 1 28 0v27',
    leaf: 'M12 72Q35 40 62 10 M25 55Q8 53 10 34Q28 34 32 46 M39 37Q39 17 57 15Q59 30 45 33 M22 62Q43 63 50 48Q34 45 28 54',
    wave: 'M5 28Q20 15 38 28T74 28 M5 40Q20 27 38 40T74 40 M5 52Q20 39 38 52T74 52 M5 64Q20 51 38 64T74 64',
    spark: 'M38 8l5 17 17 5-17 5-5 17-5-17-17-5 17-5z M62 47l3 9 9 3-9 3-3 9-3-9-9-3 9-3z',
    heart: 'M38 68C30 58 10 45 10 29C10 12 29 8 38 25C47 8 66 12 66 29C66 45 46 58 38 68Z',
  };
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
    <Svg width={68} height={68} viewBox="0 0 80 80">
      <Path d={paths[palette.motif]} fill="none" stroke={palette.accent} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      {palette.motif === 'spark' ? <Circle cx="13" cy="62" r="2" fill={palette.accent} /> : null}
    </Svg>
  </View>;
}

export default function PublicEventPage({ id, onBack, token, onSignIn }: { id: string; onBack: () => void; token: string | null; onSignIn: () => void }) {
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [linkError, setLinkError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetchWithDeadline(apiOrigin() + '/api/mobile/event-pages/' + encodeURIComponent(id), {
          signal: controller.signal, headers: { Accept: 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        });
        const data = await response.json().catch(() => null) as { page?: Page; error?: string } | null;
        if (!response.ok) throw new ApiError(data?.error || 'This Event Page is unavailable.', response.status);
        if (!data?.page || !Array.isArray(data.page.sections)) throw new Error('Gatherly returned an unexpected response.');
        if (!controller.signal.aborted) setPage(data.page);
      } catch (problem) {
        if (!controller.signal.aborted) setError(problem instanceof ApiError && problem.status === 404
          ? 'This Event Page is no longer public.' : 'Could not load this Event Page. Check your connection and try again.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision, token]);

  const openLink = useCallback(async (value: string) => {
    setLinkError('');
    try {
      const url = new URL(value);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error();
      await Linking.openURL(url.href);
    } catch { setLinkError('This link could not be opened.'); }
  }, []);

  const palette = eventPagePalette(page?.background);
  return <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]} edges={['top', 'bottom']}>

    <FloatingBackFrame label="Explore" onBack={onBack}>{onScroll => <>
    {loading ? <View style={[styles.content, floatingBackSpacing]}><ContentSkeleton kind="event" label="Loading Event Page" /></View>
      : error ? <View style={styles.center}>
        <InlineFeedback tone="error">{error}</InlineFeedback>
        <Pressable accessibilityRole="button" onPress={() => { setLoading(true); setError(''); setPage(null); setRevision(n => n + 1); }} style={styles.action}><Text style={styles.actionText}>Try again</Text></Pressable>
      </View> : page && <ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[styles.content, floatingBackSpacing]}>
        <View style={[styles.hero, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <View style={styles.heroHeading}>
            <Text style={[styles.eyebrow, { color: palette.accent }]}>EVENT PAGE</Text>
            <Ornament palette={palette} />
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: palette.ink }]}>{page.title || 'Event'}</Text>
          {!!page.description && <Text style={[styles.description, { color: palette.ink }]}>{page.description}</Text>}
          {!!page.host && <Text style={[styles.fact, { color: palette.muted }]}>Hosted by {page.host}</Text>}
          {!!page.startsAt && <Text style={[styles.fact, { color: palette.muted }]}>{displayTime(page.startsAt, page.timeZone)}</Text>}
          {!!page.area && <Text style={[styles.fact, { color: palette.muted }]}>{page.area}</Text>}
        </View>
        {!!linkError && <InlineFeedback tone="error">{linkError}</InlineFeedback>}
        {page.sections.map(section => <View key={section.key} style={[styles.section, { backgroundColor: palette.surface, borderColor: palette.line }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.ink }]}>{section.title}</Text>
          {section.items.map((item, index) => <View key={index} style={styles.item}>
            {!!item.image && /^\/api\/event-pages\/[A-Za-z0-9_-]+\/assets\/gallery-[A-Za-z0-9_-]+$/.test(item.image) &&
              <Image accessibilityLabel={item.title || 'Event gallery photo'} source={{ uri: apiOrigin() + item.image }}
                resizeMode="cover" style={styles.galleryImage} />}
            {!!item.time && <Text style={[styles.time, { color: palette.muted }]}>{displayTime(item.time, page.timeZone)}</Text>}
            {!!item.title && !item.url && <Text style={[styles.itemTitle, { color: palette.ink }]}>{item.title}</Text>}
            {!!item.text && <Text style={[styles.body, { color: palette.muted }]}>{item.text}</Text>}
            {!!item.url && <Pressable accessibilityRole="link" style={styles.link} onPress={() => void openLink(item.url!)}>
              <Text style={[styles.linkText, { color: palette.ink }]}>{item.title || 'Open link'}</Text>
              <WorkspaceIcon name="external" color={palette.ink} size={16} />
            </Pressable>}
            {!!item.image && /^\/api\/event-pages\/[A-Za-z0-9_-]+\/assets\/gallery-[A-Za-z0-9_-]+$/.test(item.image) &&
              <ModerationActions token={token} onSignIn={onSignIn} target={{ targetType: 'photo', invitationId: id,
                targetId: item.image.split('/').pop()!.replace(/^gallery-/, '') }} />}
          </View>)}
        </View>)}
        <ModerationActions token={token} onSignIn={onSignIn} target={{ targetType: 'event', invitationId: id, targetId: id }} />
      </ScrollView>}
    </>}</FloatingBackFrame>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.paper },
  nav: { paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.line },
  back: { minHeight: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { color: '#57432d', fontSize: 16, fontWeight: '600' },
  content: { padding: 20, paddingBottom: 40, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
  hero: { padding: 24, gap: 10, backgroundColor: theme.colors.surface, borderRadius: 18, borderWidth: 1, borderColor: theme.colors.line },
  heroHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 2, color: '#765a3c' },
  title: { fontFamily: 'serif', fontSize: 34, color: '#26221e' },
  description: { fontSize: 17, lineHeight: 25, color: '#453a30', marginBottom: 4 },
  fact: { fontSize: 15, lineHeight: 21, color: '#5e5143' },
  section: { padding: 20, borderRadius: 16, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.line, gap: 12 },
  sectionTitle: { fontFamily: 'serif', fontSize: 24, color: '#26221e' },
  item: { gap: 4 },
  galleryImage: { width: '100%', aspectRatio: 1.5, borderRadius: 10 },
  itemTitle: { fontSize: 16, fontWeight: '700', color: '#302820' },
  body: { fontSize: 16, lineHeight: 23, color: '#51473c' },
  time: { fontSize: 13, color: '#705b43', fontWeight: '600' },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  linkText: { fontSize: 16, fontWeight: '600', color: '#674829', textDecorationLine: 'underline' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  error: { fontSize: 16, color: '#753b2e', textAlign: 'center' },
  action: { minHeight: 48, paddingHorizontal: 24, borderRadius: 24, backgroundColor: theme.colors.ink, justifyContent: 'center' },
  actionText: { color: theme.colors.surface, fontSize: 16, fontWeight: '600' },
});
