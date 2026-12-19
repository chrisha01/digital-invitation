'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import GatherlyIcon from '@/components/GatherlyIcon';
import { refreshNotificationCount } from './NotificationLink';
import styles from './Notifications.module.css';

type Notification = {
  id: string;
  invitationId: string;
  invitationTitle: string;
  guestName: string;
  status: 'yes' | 'no' | 'maybe';
  createdAt: string;
  readAt: string | null;
};

const replyLabels = { yes: 'is going', no: 'is not going', maybe: 'might go' };

export default function NotificationsInbox() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/mobile/notifications', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setItems(data.notifications ?? []);
      setError('');
    } catch {
      setError('Could not load notifications. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function markAll() {
    setBusy(true);
    try {
      const response = await fetch('/api/mobile/notifications', {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error();
      await load();
      refreshNotificationCount();
    } catch {
      setError('Could not mark notifications as read. Please try again.');
    } finally { setBusy(false); }
  }

  async function markOne(id: string) {
    try {
      const response = await fetch('/api/mobile/notifications', {
        method: 'PATCH', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }),
      });
      if (response.ok) refreshNotificationCount();
    } catch { /* Opening the invitation still works while offline. */ }
  }

  return <main className={styles.inbox}>
    <div className={styles.heading}>
      <div><h1>Notifications</h1><p>Guest replies across your invitations.</p></div>
      {items.some((item) => !item.readAt) && <button type="button" onClick={markAll} disabled={busy}>Mark all read</button>}
    </div>
    {error && <div className={styles.message} role="alert">{error} <button type="button" onClick={load}>Retry</button></div>}
    {loading ? <div className={styles.message} role="status">Loading notifications…</div>
      : !error && items.length === 0 ? <div className={styles.empty}>
        <GatherlyIcon name="bell" size={28} /><h2>All caught up</h2><p>Guest responses will appear here when they arrive.</p>
      </div> : <ul className={styles.list}>
        {items.map((item) => <li key={item.id} className={!item.readAt ? styles.unread : undefined}>
          <Link href={`/app/i/${encodeURIComponent(item.invitationId)}`} onClick={() => { if (!item.readAt) void markOne(item.id); }}>
            <span className={styles.itemIcon}><GatherlyIcon name="users" /></span>
            <span className={styles.itemText}><strong>{item.guestName} {replyLabels[item.status]}</strong>
              <span>{item.invitationTitle}</span><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></span>
            {!item.readAt && <span className={styles.dot} aria-label="Unread" />}
          </Link>
        </li>)}
      </ul>}
  </main>;
}
