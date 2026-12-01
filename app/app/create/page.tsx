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
        <p className="m-sub">Choose a design or start blank. Either way, you’ll edit your draft first.</p>
      </header>

      <div className="m-create-options">
        <div className="m-panel">
          <h2>Choose a design</h2>
          <p>Browse designs available on your plan, then customize your card, envelope and stamp.</p>
          <Link className="btn btn-ghost" href="/app/designs">
            Browse designs
          </Link>
        </div>

        <div className="m-panel">
          <h2>Blank card</h2>
          <p>Start with a simple card and replace the sample event details before sharing.</p>
          <StartInvitation>
            Start blank
          </StartInvitation>
        </div>
      </div>

      <p className="m-note">
        Type, colours, portrait and envelope lining are set in the full card editor.
      </p>
    </main>
  );
}
