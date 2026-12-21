import { fetchWithDeadline } from './fetch-with-deadline';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';
import { apiOrigin, ApiError } from './api';
import { workspaceTheme as theme } from './workspace-theme';

const reasons = [ ['spam', 'Spam'], ['harassment', 'Harassment'], ['sexual', 'Sexual content'], ['privacy', 'Privacy concern'], ['other', 'Other'] ] as const;
type Reason = typeof reasons[number][0];
type Target = { targetType: 'event' | 'comment' | 'photo' | 'moment'; invitationId: string; targetId: string };

export async function moderationRequest(token: string, body?: object) {
  const response = await fetchWithDeadline(apiOrigin() + '/api/moderation', {
    method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null) as { error?: string; blocks?: { id: string; label: string }[] } | null;
  if (!response.ok) throw new ApiError(data?.error || 'Could not complete this request.', response.status);
  return data;
}

export default function ModerationActions({ token, target, onSignIn }: { token: string | null; target: Target; onSignIn?: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  function requireAccount(action: () => void) {
    if (token) { action(); return; }
    Alert.alert('Sign in required', 'Sign in to report content or block its author.', [
      { text: 'Cancel', style: 'cancel' }, ...(onSignIn ? [{ text: 'Sign in', onPress: onSignIn }] : []),
    ]);
  }
  async function send(action: 'report' | 'block', reason?: Reason) {
    if (!token || busy) return;
    setBusy(true);
    try {
      await moderationRequest(token, { action, ...target, ...(reason ? { reason } : {}) });
      setOpen(false);
      Alert.alert(action === 'report' ? 'Report sent' : 'Author blocked', action === 'report'
        ? 'Thank you. Your report has been submitted.' : 'You can manage blocked accounts in Account settings.');
    } catch (problem) {
      Alert.alert('Could not complete request', problem instanceof Error ? problem.message : 'Please try again.');
    } finally { setBusy(false); }
  }
  return <View>
    <View style={s.row}>
    <Pressable accessibilityRole="button" style={s.link} onPress={() => requireAccount(() => setOpen(true))}><Text style={s.text}>Report</Text></Pressable>
    <Pressable accessibilityRole="button" style={s.link} onPress={() => requireAccount(() => Alert.alert('Block author?',
      'Their content will be hidden from your discovery results.', [{ text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: () => void send('block') }]))}><Text style={s.text}>Block author</Text></Pressable>
    </View>
    {open && <View style={s.reportForm}>
        <Text accessibilityRole="header" style={s.heading}>Report content</Text>
        <Text style={s.text}>Choose the reason that best describes the issue.</Text>
        {reasons.map(([reason, label]) => <Pressable key={reason} accessibilityRole="button" disabled={busy}
          onPress={() => void send('report', reason)} style={s.option}><Text style={s.text}>{label}</Text></Pressable>)}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => setOpen(false)} style={s.link}><Text style={s.text}>Cancel</Text></Pressable>
    </View>}
  </View>;
}

export function BlockedAccounts({ token, onExpired }: { token: string; onExpired: () => void }) {
  const [blocks, setBlocks] = useState<{ id: string; label: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void moderationRequest(token).then(data => {
      if (!data || !Array.isArray(data.blocks)) throw new Error('Could not load blocked accounts.');
      if (active) setBlocks(data.blocks);
    }).catch(problem => {
      if (!active) return;
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      // Older live deployments do not expose moderation yet. There are no
      // blocked accounts to manage on those deployments.
      else if (problem instanceof ApiError && problem.status === 404) { setBlocks([]); setError(''); }
      else setError(problem instanceof Error ? problem.message : 'Please try again.');
    });
    return () => { active = false; };
  }, [token, onExpired]);
  async function update(blockId?: string) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (blockId) await moderationRequest(token, { action: 'unblock', blockId });
      const data = await moderationRequest(token);
      if (!data || !Array.isArray(data.blocks)) throw new Error('Could not load blocked accounts.');
      setBlocks(data.blocks);
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 401) onExpired();
      else if (problem instanceof ApiError && problem.status === 404) { setBlocks([]); setError(''); }
      else setError(problem instanceof Error ? problem.message : 'Please try again.');
    } finally { setBusy(false); }
  }
  if (!blocks?.length && !error) return null;
  return <View>
    {!!blocks?.length && <Text accessibilityRole="header" style={s.text}>Blocked accounts</Text>}
    {blocks?.map(block => <View key={block.id} style={s.row}>
      <Text style={s.text}>{block.label}</Text>
      <Pressable accessibilityRole="button" disabled={busy} style={s.link} onPress={() => void update(block.id)}><Text style={s.text}>Unblock</Text></Pressable>
    </View>)}
    {!!error && <Text accessibilityRole="alert" style={s.text}>{error}</Text>}
    {!!error && <Pressable accessibilityRole="button" disabled={busy} style={s.link} onPress={() => void update()}><Text style={s.text}>Retry</Text></Pressable>}
  </View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 }, link: { minHeight: 48, justifyContent: 'center' },
  text: { color: theme.colors.accentText, fontSize: 15 },
  reportForm: { padding: 14, gap: 8, backgroundColor: theme.colors.surface, borderRadius: 12 },
  heading: { color: theme.colors.ink, fontSize: 26, fontWeight: '600' },
  blockPanel: { padding: 18, gap: 8, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 16, backgroundColor: theme.colors.surface },
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: theme.colors.line, borderRadius: 12 },
});
