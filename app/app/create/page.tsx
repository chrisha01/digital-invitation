import Link from 'next/link';
import StartInvitation from '@/components/app/StartInvitation';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppCreatePage() {
  await requireUser('/app/create');

  return (
    <main className="m-page m-page-create">
      <header className="m-head">
        <h1 className="m-title">Start an invitation</h1>
        <p className="m-sub">Add the details you have. You can change them later.</p>
      </header>

      <div className="m-create-options">
        <section className="m-panel m-quick-start-panel">
          <StartInvitation quickSetup>
            Create draft
          </StartInvitation>
        </section>
      </div>

      <p className="m-note">Want to choose a style first? <Link href="/app/designs">Browse designs</Link></p>
    </main>
  );
}
