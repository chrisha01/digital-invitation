'use client';

import { useState } from 'react';
import styles from './ModerationActions.module.css';

export type ModerationContext = {
  invitationId: string;
  access?: { guestId: string; token: string };
  signedIn?: boolean;
};

export async function moderationRequest(context: Partial<ModerationContext>, payload?: object) {
  const headers: Record<string, string> = {};
  if (context.access) {
    headers['X-Gatherly-Guest-Id'] = context.access.guestId;
    headers['X-Gatherly-Guest-Token'] = context.access.token;
  }
  if (payload) headers['Content-Type'] = 'application/json';
  const query = context.invitationId ? '?' + new URLSearchParams({ invitationId: context.invitationId }) : '';
  const response = await fetch('/api/moderation' + (payload ? '' : query), {
    method: payload ? 'POST' : 'GET', headers, cache: 'no-store',
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Could not complete the request. Please try again.');
  return result;
}

export default function ModerationActions({ invitationId, access, signedIn, targetType, targetId }: ModerationContext & {
  targetType: 'event' | 'comment' | 'photo' | 'moment'; targetId: string;
}) {
  const [mode, setMode] = useState<'report' | 'block' | null>(null);
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [blockId, setBlockId] = useState<string | null>(null);
  if (!signedIn && !access) return <p className={styles.note}><a href={'/signin?' + new URLSearchParams({ next: `/event-page/${encodeURIComponent(invitationId)}` })}>Sign in</a> to report or block.</p>;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!mode || busy) return;
    setBusy(true); setError('');
    try {
      const result = await moderationRequest({ invitationId, access }, { action: mode, invitationId, targetType, targetId,
        ...(mode === 'report' ? { reason, details } : {}) });
      if (mode === 'block') setBlockId(result.blockId ?? null);
      setMessage(mode === 'report' ? 'Report sent for review.' : 'Blocked. Refresh to update this page.');
      setMode(null); setDetails('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function undoBlock() {
    if (!blockId || busy) return;
    setBusy(true); setError('');
    try {
      await moderationRequest({ invitationId, access }, { action: 'unblock', invitationId, blockId });
      setBlockId(null); setMessage('Block removed.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  function open(next: 'report' | 'block') { setMode(next); setError(''); setMessage(''); }
  return <div className={styles.actions}>
    {!mode && <><button type="button" onClick={() => open('report')}>Report</button>
      <button type="button" onClick={() => open('block')}>Block {targetType === 'event' ? 'host' : 'contributor'}</button></>}
    {mode && <form className={styles.form} onSubmit={submit}>
      <strong>{mode === 'report' ? 'Report this content' : 'Block this contributor?'}</strong>
      {mode === 'report' ? <>
        <label>Reason<select value={reason} onChange={e => setReason(e.target.value)}>
          <option value="spam">Spam</option><option value="harassment">Harassment</option>
          <option value="sexual">Sexual content</option><option value="privacy">Privacy concern</option><option value="other">Other</option>
        </select></label>
        <label>Details (optional)<textarea maxLength={1000} value={details} onChange={e => setDetails(e.target.value)} /></label>
      </> : <p>Their content will be hidden from you where blocking is supported.</p>}
      <div><button type="submit" disabled={busy}>{mode === 'report' ? 'Send report' : 'Confirm block'}</button>
        <button type="button" disabled={busy} onClick={() => setMode(null)}>Cancel</button></div>
    </form>}
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {blockId && <button type="button" disabled={busy} onClick={() => void undoBlock()}>Undo block</button>}
  </div>;
}
