import type { Metadata } from 'next';
import Link from 'next/link';
import BrandMark from '@/components/BrandMark';
import ResetForm from '@/components/ResetForm';
import { emailSetup } from '@/lib/email';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Reset your password',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; next?: string | string[] }>;
}) {
  const { token, next } = await searchParams;
  // Whether this server can actually deliver a reset link; says nothing about
  // which addresses have accounts.
  const canEmail = Boolean(emailSetup().provider);

  return (
    <div className="auth-shell">
      <header className="home-nav auth-nav">
        <Link href="/" className="brand">
          <BrandMark />
        </Link>
      </header>
      <main className="auth-main">
        <ResetForm
          token={typeof token === 'string' ? token : undefined}
          next={safeAuthDestination(next) ?? DEFAULT_AUTH_DESTINATION}
          canEmail={canEmail}
        />
      </main>
    </div>
  );
}
