import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import BrandMark from '@/components/BrandMark';
import DesignFonts from '@/components/DesignFonts';
import Editor from '@/components/Editor';
import StartInvitation from '@/components/app/StartInvitation';
import { canManage } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { getInvitation, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Start an invitation',
  robots: { index: false, follow: false },
};

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; design?: string }>;
}) {
  const { id, design } = await searchParams;
  // Signing in again should land back on the invitation being edited, or on a
  // new one in the design that was picked.
  const next = id
    ? `/create?id=${encodeURIComponent(id)}`
    : design
      ? `/create?design=${encodeURIComponent(design)}`
      : '/create';
  const user = await requireUser(next);

  if (id) {
    const existing = await getInvitation(id);
    if (!existing || !canManage(existing, user)) notFound();
    // The owner's plan, the same one the save route enforces: a co-host editing
    // a shared invitation sees exactly the designs the server will accept.
    return (
      <>
        <DesignFonts />
        <Editor key={id} initial={existing} plan={await ownerPlan(existing.ownerId)} explicitFullEditor />
      </>
    );
  }

  // Viewing this page writes nothing: the invitation is created by the button,
  // so a prefetch, a refresh or a return here cannot leave duplicates behind.
  return (
    <main className="m-page">
      <header className="m-head">
        {/* Without this the page had no way back to the site at all. */}
        <Link href="/" className="brand m-brand">
          <BrandMark />
        </Link>
        <h1 className="m-title">Start an invitation</h1>
        <p className="m-sub">The card opens in the editor, where every word and colour is yours.</p>
      </header>

      <div className="m-panel">
        <h2>{design ? 'Your chosen design' : 'A new card'}</h2>
        <p>Nothing is sent until you share it, so start whenever you are ready.</p>
        <StartInvitation design={design}>
          Start the card
        </StartInvitation>
      </div>
    </main>
  );
}
