'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DiscussionReaction } from '@/lib/guest-discussion';
import ModerationActions from './ModerationActions';
import BlockedAccounts from './BlockedAccounts';
import styles from './GuestDiscussion.module.css';
import { ensureContentRules } from '@/lib/client-content-rules';

type Post = {
  id: string; authorName: string; authorRole: 'host' | 'guest'; body: string;
  createdAt: string; parentId?: string; visibility: 'group' | 'private';
  pinned: boolean; hidden: boolean; deleted: boolean; own: boolean;
  reactions: { emoji: DiscussionReaction; count: number; active: boolean }[];
};
type Data = {
  enabled: boolean; role: 'host' | 'guest'; owner: boolean; unread: number; watching: boolean; posts: Post[];
  invitedGuestIds?: string[]; blockedGuestIds?: string[]; guests?: { id: string; name: string }[];
};
export type DiscussionAccess = { guestId: string; token: string };

export default function GuestDiscussion({ invitationId, access, manage = false, configure = false }: {
  invitationId: string; access?: DiscussionAccess; manage?: boolean; configure?: boolean;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(manage);
  const [text, setText] = useState('');
  const [privateQuestion, setPrivateQuestion] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const revision = useRef(0);
  const compose = useRef<HTMLTextAreaElement>(null);
  const endpoint = `/api/invitations/${encodeURIComponent(invitationId)}/discussion`;
  const headers = useCallback((): Record<string, string> => ({
    ...(access ? { 'X-Gatherly-Guest-Id': access.guestId, 'X-Gatherly-Guest-Token': access.token } : {}),
  }), [access?.guestId, access?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      const version = revision.current;
      try {
        const response = await fetch(endpoint, { headers: headers(), cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Discussion is unavailable.');
        const result = await response.json() as Data;
        if (version === revision.current) { setData(result); setError(''); }
      } catch (error) {
        if (!controller.signal.aborted && version === revision.current) {
          setData(null); setError(error instanceof Error ? error.message : 'Could not load discussion.');
        }
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [endpoint, headers, open]);

  async function action(payload: Record<string, unknown>) {
    if (busy) return false;
    revision.current += 1;
    setBusy(true); setError('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.posts) throw new Error(result?.error ?? 'Could not save. Please try again.');
      revision.current += 1;
      setData(result as Data);
      return true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save. Please try again.');
      return false;
    } finally { setBusy(false); }
  }

  function toggleOpen(value: boolean) {
    setOpen(value);
    if (value && data?.unread) void action({ action: 'read' });
  }
  function openSettings() {
    if (!settingsOpen && data) {
      setEnabled(data.enabled);
      setSelected(data.invitedGuestIds ?? []);
    }
    setSettingsOpen(!settingsOpen);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    try { if (!await ensureContentRules(invitationId, headers())) return; }
    catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not load content rules.'); return; }
    if (await action({ action: 'post', text, private: privateQuestion, parentId: replyTo })) {
      setText(''); setReplyTo(null); setPrivateQuestion(false);
    }
  }
  function renderPost(post: Post) {
    return (
      <article className={styles.post} key={post.id}>
        <div className={styles.meta}>
          <strong>{post.authorName}</strong>
          {post.authorRole === 'host' && <span>Host</span>}
          {post.visibility === 'private' && <span>Private</span>}
          {post.pinned && <span>Pinned</span>}
          {post.hidden && <span>Hidden</span>}
          <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>
        </div>
        <p className={styles.body}>{post.deleted ? 'Message removed' : post.body}</p>
        {!post.deleted && <div className={styles.actions}>
          {post.reactions.map(r => <button key={r.emoji} type="button" disabled={busy}
            aria-label={`React ${r.emoji}, ${r.count} reactions`} aria-pressed={r.active}
            onClick={() => void action({ action: 'react', postId: post.id, emoji: r.emoji })}>
            {r.emoji} {r.count || ''}
          </button>)}
          {!post.parentId && !post.hidden && <button type="button" onClick={() => {
            setReplyTo(post.id); setPrivateQuestion(false); compose.current?.focus();
          }}>Reply</button>}
          {post.own && <button type="button" disabled={busy} onClick={() => void action({ action: 'delete', postId: post.id })}>Remove</button>}
          {data?.role === 'host' && <>
            {!post.parentId && <button type="button" disabled={busy} onClick={() => void action({ action: post.pinned ? 'unpin' : 'pin', postId: post.id })}>{post.pinned ? 'Unpin' : 'Pin'}</button>}
            <button type="button" disabled={busy} onClick={() => void action({ action: post.hidden ? 'show' : 'hide', postId: post.id })}>{post.hidden ? 'Show' : 'Hide'}</button>
          </>}
        </div>}
        {!post.deleted && !post.own && <ModerationActions invitationId={invitationId} access={access}
          signedIn={data?.role === 'host'} targetType="comment" targetId={post.id} />}
      </article>
    );
  }
  const roots = data?.posts.filter(p => !p.parentId).sort((a, b) => Number(b.pinned) - Number(a.pinned)) ?? [];
  return (
    <section className={`${styles.panel} ${manage ? styles.manage : ''}`} aria-label="Guest discussion">
      {configure ? <div className={styles.heading}><h2>Guest discussion access</h2></div> : manage ? <div className={styles.heading}><h2>Guest discussion</h2></div> : (
        <button type="button" className={styles.summary} aria-expanded={open} onClick={() => toggleOpen(!open)}>
          <span>Guest discussion {Boolean(data?.unread) && <b className={styles.badge}>{data?.unread} new</b>}</span>
          <span aria-hidden="true">{open ? '−' : '+'}</span>
        </button>
      )}
      {!data && !error && <p className={styles.note} role="status">Loading discussion…</p>}
      {configure && data?.owner && <button type="button" className={styles.control} aria-expanded={settingsOpen} onClick={openSettings}>
        {settingsOpen ? 'Close settings' : 'Discussion access'}
      </button>}
      {configure && settingsOpen && data?.owner && <div className={styles.settings}>
        <label><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Enable guest discussion</label>
        <p>Choose who can read and post. Guests must use their personal invitation link.</p>
        <div className={styles.roster}>{data.guests?.map(g => <div key={g.id} className={styles.guestRow}>
          <label><input type="checkbox" checked={selected.includes(g.id)} onChange={e => setSelected(old =>
            e.target.checked ? [...old, g.id] : old.filter(id => id !== g.id))} /> {g.name}</label>
        </div>)}</div>
        <p>Access changes take effect immediately when saved.</p>
        <button type="button" className={styles.primary} disabled={busy} onClick={async () => {
          if (await action({ action: 'settings', enabled, invitedGuestIds: selected })) setSettingsOpen(false);
        }}>Save access</button>
      </div>}
      {manage && !configure && data?.owner && Boolean(data.guests?.length) && <details className={styles.settings}>
        <summary>Participant moderation</summary>
        {data.guests?.map(g => <div key={g.id} className={styles.guestRow}>
          <span>{g.name}</span>
          <button type="button" disabled={busy} onClick={() => void action({
            action: data.blockedGuestIds?.includes(g.id) ? 'unblock' : 'block', guestId: g.id,
          })}>{data.blockedGuestIds?.includes(g.id) ? 'Unblock' : 'Block'}</button>
        </div>)}
      </details>}
      {!configure && open && data && (data.enabled ? <>
        {access && <BlockedAccounts context={{ invitationId, access }} />}
        <p className={styles.note}>Invited guests and hosts can see group messages. Private questions are visible only to their author and the host team.</p>
        {data.role === 'guest' && <label className={styles.check}><input type="checkbox" checked={data.watching}
          disabled={busy} onChange={e => void action({ action: 'watch', enabled: e.target.checked })} />
          Notify me here about group updates
        </label>}
        {Boolean(data.unread) && <button type="button" disabled={busy} onClick={() => void action({ action: 'read' })}>Mark as read</button>}
        {roots.length ? roots.map(root => <div className={styles.thread} key={root.id}>
          {renderPost(root)}
          <div className={styles.replies}>{data.posts.filter(p => p.parentId === root.id).map(renderPost)}</div>
        </div>) : <p className={styles.note}>No messages yet.</p>}
        <form className={styles.compose} onSubmit={submit}>
          <label htmlFor={`discussion-${manage ? 'host' : 'guest'}-${invitationId}`}>{replyTo ? `Reply to ${roots.find(p => p.id === replyTo)?.authorName ?? 'thread'}` : 'Write a message'}</label>
          <textarea ref={compose} id={`discussion-${manage ? 'host' : 'guest'}-${invitationId}`} maxLength={1000}
            value={text} onChange={e => setText(e.target.value)} placeholder="Share a question or update…" required />
          {!replyTo && data.role === 'guest' && <label className={styles.check}><input type="checkbox" checked={privateQuestion} onChange={e => setPrivateQuestion(e.target.checked)} /> Ask the hosts privately</label>}
          <div className={styles.actions}>
            <button className={styles.primary} disabled={busy || !text.trim()}>Send {replyTo ? 'reply' : 'message'}</button>
            {replyTo && <button type="button" onClick={() => setReplyTo(null)}>Cancel reply</button>}
          </div>
        </form>
      </> : <p className={styles.note}>Discussion is paused. Configure access in the Event Page editor.</p>)}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}
