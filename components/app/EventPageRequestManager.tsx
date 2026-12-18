'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { EventRequestItem } from '@/lib/event-page-requests';
import styles from '../EventPageRequests.module.css';

/** Review requests from the Event Page editor. Approval adds an invited guest. */
export default function EventPageRequestManager({ id, onGuestList }: { id: string; onGuestList?: () => void }) {
  const [requests, setRequests] = useState<EventRequestItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const endpoint = `/api/event-pages/${encodeURIComponent(id)}/requests`;
  const load = useCallback(async () => {
    const response = await fetch(endpoint, { cache: 'no-store' });
    const body = await response.json().catch(() => null) as { requests?: EventRequestItem[]; error?: string } | null;
    if (!response.ok || !body?.requests) throw new Error(body?.error ?? 'Could not load requests.');
    return body.requests;
  }, [endpoint]);
  useEffect(() => {
    let active = true;
    load().then(rows => { if (active) setRequests(rows); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load requests.'); });
    return () => { active = false; };
  }, [load]);

  async function refresh() {
    setBusy(true); setError(''); setNotice('');
    try { setRequests(await load()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load requests.'); }
    finally { setBusy(false); }
  }
  async function review(requestId: string, action: 'approve' | 'decline') {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestId, action }),
      });
      const body = await response.json().catch(() => null) as { request?: EventRequestItem; error?: string } | null;
      if (!response.ok || !body?.request) throw new Error(body?.error ?? 'Could not review this request.');
      const updated = body.request;
      setRequests(rows => rows?.map(row => row.id === updated.id ? updated : row) ?? rows);
      setNotice(action === 'approve' ? 'Guest added. Share their personal link from the guest list.' : 'Request declined.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not review this request.'); }
    finally { setBusy(false); }
  }
  return <div className={styles.manager}>
    <p>Approve requests to add guests to the invitation. Share personal links from the guest list after approval.</p>
    <button type="button" disabled={busy} onClick={() => void refresh()}>Refresh requests</button>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {requests === null && !error && <p role="status">Loading requests…</p>}
    {requests?.length === 0 && <p>No requests yet.</p>}
    {requests?.map(row => <div className={styles.request} key={row.id}>
      <strong>{row.name}</strong><span>{row.email}</span><span>{row.status}</span>
      {row.status === 'pending' && <div className={styles.actions}>
        <button type="button" disabled={busy} onClick={() => void review(row.id, 'approve')}>Approve</button>
        <button type="button" disabled={busy} onClick={() => void review(row.id, 'decline')}>Decline</button>
      </div>}
    </div>)}
    {onGuestList ? <button type="button" onClick={onGuestList}>Open guest list</button>
      : <Link href={`/app/i/${encodeURIComponent(id)}/guests`}>Open guest list</Link>}
  </div>;
}
