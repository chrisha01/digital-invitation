import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import BrandMark from '@/components/BrandMark';
import { currentUser } from '@/lib/auth';
import { DEFAULT_AUTH_DESTINATION, safeAuthDestination } from '@/lib/auth-destination';
import { googleSetup } from '@/lib/google';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; google?: string | string[] }>;
}) {
  const { next, google } = await searchParams;
  const target = safeAuthDestination(next, { allowCoHost: true }) ?? DEFAULT_AUTH_DESTINATION;

  const user = await currentUser();
  if (user) redirect(target);

  return (
    <div className="auth-shell">
      <header className="home-nav auth-nav">
        <Link href="/" className="brand">
          <BrandMark />
        </Link>
      </header>
      <main className="auth-main">
        <AuthForm
          next={target}
          google={Boolean(googleSetup())}
          googleFailed={typeof google === 'string' ? google : undefined}
        />
      </main>
    </div>
  );
}
