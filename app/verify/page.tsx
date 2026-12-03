import type { Metadata } from 'next';
import Link from 'next/link';
import BrandMark from '@/components/BrandMark';
import VerifyForm from '@/components/VerifyForm';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Confirm your email',
  robots: { index: false, follow: false },
  // The link carries a one-time token, so it must not leak in a referer.
  referrer: 'no-referrer',
};

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; next?: string | string[] }>;
}) {
  const { token, next } = await searchParams;

  return (
    <div className="auth-shell">
      <header className="home-nav auth-nav">
        <Link href="/" className="brand">
          <BrandMark />
        </Link>
      </header>
      <main className="auth-main">
        <VerifyForm
          token={typeof token === 'string' ? token : undefined}
          next={safeAuthDestination(next, { allowCoHost: true }) ?? DEFAULT_AUTH_DESTINATION}
        />
      </main>
    </div>
  );
}
