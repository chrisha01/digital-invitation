import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { adminAccess } from '@/lib/admin-access';
import { getPool } from '@/lib/db';
import type { Invitation } from '@/lib/types';
import { reviewReport } from './actions';
import styles from '../admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Moderation | Gatherly', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

type Report = { id: string; target_type: string; target_id: string; invitation_id: string; reason: string;
  details: string; status: string; created_at: Date; document: Invitation | null };

export default async function ModerationPage() {
  const access = await adminAccess();
  if (access.status === 'signed-out') redirect('/signin?next=%2Fadmin%2Fmoderation');
  if (access.status === 'mfa-required') redirect('/admin/unlock');
  if (access.status !== 'authorized') notFound();
  const { rows } = await getPool().query<Report>(
    `select r.id, r.target_type, r.target_id, r.invitation_id, r.reason, r.details, r.status, r.created_at, i.document
       from moderation_reports r left join invitations i on i.id=r.invitation_id
       order by (r.status='pending') desc, r.created_at desc limit 100`,
  );
  return <main className={styles.shell}>
    <header className={styles.header}><div><Link href="/admin">Administration</Link><h1>Moderation</h1></div></header>
    <section className={styles.panel}>
      <h2>Reports</h2>
      <p>Review reports and hide confirmed violations from viewers. The latest 100 reports are shown.</p>
      {!rows.length && <p>No reports yet.</p>}
      {rows.map(r => {
        const page = r.document?.eventPage?.published;
        const text = r.target_type === 'comment' ? r.document?.guestDiscussion?.posts.find(p => p.id === r.target_id)?.body
          : r.target_type === 'event' ? [page?.title, page?.description].filter(Boolean).join(' — ')
          : r.target_type === 'photo' ? page?.gallery?.find(p => p.id === r.target_id)?.caption : undefined;
        return <article key={r.id} className={styles.panel}>
          <h3>{r.target_type} · {r.reason} · {r.status}</h3>
          <p>{new Date(r.created_at).toISOString()} · {r.invitation_id} / {r.target_id}</p>
          {text && <p>{text}</p>}
          {(r.target_type === 'photo' || r.target_type === 'moment') && <img
            src={'/api/admin/moderation/' + r.id + '/image'} alt="Reported image" width={240} height={160}
            style={{ objectFit: 'contain', maxWidth: '100%' }} />}
          {r.details && <p>Report details · {r.details}</p>}
          {r.status === 'pending' && <form action={reviewReport}>
            <input type="hidden" name="id" value={r.id} />
            <button name="status" value="actioned">Hide content</button>{' '}
            <button name="status" value="dismissed">Dismiss</button>
          </form>}
        </article>;
      })}
    </section>
  </main>;
}
