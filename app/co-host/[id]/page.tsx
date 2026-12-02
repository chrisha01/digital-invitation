import type { Metadata } from 'next';
import Link from 'next/link';
import BrandMark from '@/components/BrandMark';
import { requireUser } from '@/lib/auth';
import { readCoHostToken } from '@/lib/co-host-token';
import AcceptCoHost from './accept';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Accept co-host invitation',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function CoHostPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { id } = await params;
  const { token } = await searchParams;
  const valid = typeof token === 'string' && await readCoHostToken(id, token);
  const next = `/co-host/${encodeURIComponent(id)}?${new URLSearchParams({ token: token ?? '' })}`;
  const user = valid ? await requireUser(next) : null;

  return (
    <div className="auth-shell">
      <header className="home-nav auth-nav">
        <Link href="/" className="brand"><BrandMark /></Link>
      </header>
      <main className="auth-main">
        {user && token ? <AcceptCoHost id={id} token={token} email={user.email} next={next} /> : (
          <div className="auth-card">
            <h1>Co-host invitation unavailable</h1>
            <p>Check your email for the latest link, or ask the owner to send a new one.</p>
          </div>
        )}
      </main>
    </div>
  );
}
