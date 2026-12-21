import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import SignOutButton from '@/components/SignOutButton';
import { adminAccess } from '@/lib/admin-access';
import { getAdminOverview, listAdminAccounts } from '@/lib/admin-data';
import AccountRows from './AccountRows';
import AccountLookup from './AccountLookup';
import styles from './admin.module.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Administration',
  description: 'Private Gatherly administration.',
  referrer: 'no-referrer',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  openGraph: null,
  twitter: null,
};

const number = new Intl.NumberFormat('en');
const sections = [
  ['overview', 'Overview'], ['attention', 'Needs attention'], ['accounts', 'Accounts & events'],
  ['billing', 'Billing'], ['health', 'Health & configuration'],
] as const;

function Count({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value === undefined ? <span className={styles.muted}>Unavailable</span> : number.format(value)}</dd>
    </div>
  );
}

function Config({ label, configured }: { label: string; configured: boolean }) {
  return <div><dt>{label}</dt><dd>{configured ? 'Configured' : 'Not configured'}</dd></div>;
}

function AccountDirectory({ data }: { data: Awaited<ReturnType<typeof listAdminAccounts>> | null }) {
  if (!data) return <p role="status" className={styles.notice}>Account list unavailable. Reload the page to try again.</p>;
  if (!data.total) return <p className={styles.lookupStatus}>No accounts have been created yet.</p>;
  const { accounts, total, page, pageSize } = data;
  const start = (page - 1) * pageSize;
  const pages = Math.ceil(total / pageSize);
  return (
    <div className={styles.directory} id="account-list">
      <div className={styles.directoryBar}>
        <h3>All accounts</h3>
        <span>{number.format(start + 1)}–{number.format(start + accounts.length)} of {number.format(total)} · Newest first</span>
      </div>
      <AccountRows accounts={accounts} />
      {pages > 1 && (
        <nav className={styles.directoryBar} aria-label="Account pages">
          {page > 1 && <a href={`/admin?accountsPage=${page - 1}#account-list`}>Previous</a>}
          <span>Page {number.format(page)} of {number.format(pages)}</span>
          {page < pages && <a href={`/admin?accountsPage=${page + 1}#account-list`}>Next</a>}
        </nav>
      )}
    </div>
  );
}

export default async function AdminPage({ searchParams }: {
  searchParams?: Promise<{ accountsPage?: string | string[] }>;
}) {
  const access = await adminAccess();
  if (access.status === 'signed-out') redirect('/signin?next=%2Fadmin');
  if (access.status === 'mfa-required') redirect('/admin/unlock');
  if (access.status !== 'authorized') notFound();

  const rawPage = (await searchParams)?.accountsPage;
  const page = typeof rawPage === 'string' && /^[1-9]\d{0,8}$/.test(rawPage) ? Number(rawPage) : 1;
  const [overview, directory] = await Promise.all([
    getAdminOverview().catch(() => null),
    listAdminAccounts(access.user.id, page).catch(() => null),
  ]);
  const health = overview?.health;
  const databaseUp = health?.database === 'up';
  const totalsAvailable = databaseUp && overview?.totalsAvailable !== false;
  const counts = totalsAvailable ? overview?.counts : undefined;
  const billing = totalsAvailable ? overview?.billing : undefined;
  const needsAttention = [
    health?.database === 'down' && 'The database is unreachable. Totals and billing counts are unavailable.',
    health?.schema === 'pending' && 'Database migrations are pending.',
    health?.schema === 'unknown' && 'The database schema could not be verified.',
    databaseUp && !totalsAvailable && 'Totals and billing counts could not be read.',
    Boolean(billing?.unresolved || billing?.creationUncertain) && 'Checkout records need review. See Billing for the recorded counts.',
  ].filter((item): item is string => typeof item === 'string');

  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#admin-content">Skip to admin content</a>
      <header className={styles.header}>
        <div className={styles.brand}>
          <div className="brand"><span className="brand-mark" aria-hidden="true">g</span><span className="brand-word">Gatherly</span></div>
          <span className={styles.eyebrow}>Private administration</span>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.badge}>Read-only</span>
          <SignOutButton next="/signin?next=%2Fadmin" />
        </div>
      </header>
      <div className={styles.workspace}>
        <nav className={styles.nav} aria-label="Admin sections">
          {sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>
        <main className={styles.main} id="admin-content" tabIndex={-1}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}>Operations desk</p>
            <h1>Admin dashboard</h1>
            <p className={styles.muted}>Review recorded activity, look up accounts and events, and check system configuration.</p>
            <Link href="/admin/moderation">Review moderation reports</Link>
          </div>
          {!overview && <p role="status" className={styles.notice}>Overview data is temporarily unavailable. Try reloading this page.</p>}
          <div className={styles.monitorGrid}>
            <section id="overview" className={styles.panel} aria-labelledby="overview-title">
              <h2 id="overview-title">Overview</h2>
              <p className={styles.muted}>Totals recorded in Gatherly.</p>
              <dl className={styles.metrics}>
                <Count label="Accounts" value={counts?.accounts} />
                <Count label="Invitations" value={counts?.invitations} />
                <Count label="RSVPs" value={counts?.rsvps} />
              </dl>
            </section>
            <section id="attention" className={`${styles.panel} ${styles.attention}`} aria-labelledby="attention-title">
              <h2 id="attention-title">Needs attention</h2>
              {needsAttention.length > 0 ? (
                <ul className={styles.signals}>{needsAttention.map((item) => <li key={item}>{item}</li>)}</ul>
              ) : (
                <p className={styles.muted}>{overview ? 'No issues flagged by these checks.' : 'Checks are unavailable.'}</p>
              )}
            </section>
          </div>
          <section id="accounts" className={styles.panel} aria-labelledby="accounts-title">
            <h2 id="accounts-title">Accounts &amp; events</h2>
            <p className={styles.muted}>Browse all accounts or look up an email address or event ID for details.</p>
            <AccountLookup />
            <AccountDirectory data={directory} />
          </section>
          <div className={styles.detailGrid}>
            <section id="billing" className={styles.panel} aria-labelledby="billing-title">
              <h2 id="billing-title">Billing</h2>
              <p className={styles.muted}>Recorded checkout states, not live provider status.</p>
              <dl className={styles.rows}>
                <Count label="Unresolved checkouts" value={billing?.unresolved} />
                <Count label="Checkout creation uncertain" value={billing?.creationUncertain} />
              </dl>
              <p className={styles.muted}>Creation-uncertain records are included in unresolved checkouts. An unresolved checkout does not establish whether a charge was made. Look up an account to see its verified receipts on record.</p>
            </section>
            <section id="health" className={styles.panel} aria-labelledby="health-title">
              <h2 id="health-title">Health &amp; configuration</h2>
              <p className={styles.muted}>Provider settings are configuration indicators, not delivery checks.</p>
              {health ? <dl className={styles.rows}>
                <div><dt>Database</dt><dd>{health.database === 'up' ? 'Reachable' : 'Unreachable'}</dd></div>
                <div><dt>Database schema</dt><dd>{{ current: 'Current', pending: 'Pending', unknown: 'Unknown' }[health.schema]}</dd></div>
                <Config label="Email" configured={health.emailConfigured} />
                <Config label="BayadGate" configured={health.bayadGateConfigured} />
                <Config label="Polar (legacy)" configured={health.polarConfigured} />
                <Config label="SMS" configured={health.smsConfigured} />
              </dl> : <p className={styles.notice}>Health and configuration checks are unavailable.</p>}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
