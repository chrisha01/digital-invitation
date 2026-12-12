import Link from 'next/link';
import StartInvitation from '@/components/app/StartInvitation';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AppCreatePage() {
  await requireUser('/app/create');

  return (
    <main className="m-page m-page-create">
      <header className="m-head">
        <p className="m-eyebrow">Quick start</p>
        <h1 className="m-title">Start with the essentials</h1>
        <p className="m-sub">Save a draft in a few seconds. You can refine the card and event page whenever you’re ready.</p>
      </header>

      <div className="m-create-options">
        <section className="m-panel m-quick-start-panel">
          <h2>Your event basics</h2>
          <StartInvitation quickSetup>
            Create draft &amp; design card
          </StartInvitation>
        </section>
      </div>

      <p className="m-note">Want to choose a style first? <Link href="/app/designs">Browse designs</Link></p>
    </main>
  );
}
