import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import BrandMark from '@/components/BrandMark';
import DesignFonts from '@/components/DesignFonts';
import Editor from '@/components/Editor';
import CreateInvitationWorkspace from '@/components/app/CreateInvitationWorkspace';
import { canManage } from '@/lib/access';
import { currentUser, requireUser } from '@/lib/auth';
import { getInvitation, ownerPlan } from '@/lib/store';
import { hasDraftAccess } from '@/lib/draft-access';
import { DESIGNS } from '@/lib/designs';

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
  // Starting a new invitation is intentionally available before sign-in. The
  // create API issues a private draft credential so this browser can edit it;
  // opening an existing invitation in the full editor still requires an account.
  const user = id ? await requireUser(next) : await currentUser();

  if (id) {
    const existing = await getInvitation(id);
    const cookieHeader = (await cookies()).getAll().map(({ name, value }) => `${name}=${value}`).join('; ');
    const draftAccess = await hasDraftAccess(new Request('http://localhost', { headers: { cookie: cookieHeader } }), id);
    if (!existing || !user || (!canManage(existing, user) && !draftAccess)) notFound();
    // Pass the owner's plan so co-hosts see the same guest and seating limits.
    const plan = await ownerPlan(existing.ownerId);
    return (
      <>
        <DesignFonts />
        <Editor key={id} initial={existing} plan={plan} explicitFullEditor />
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
        <p className="m-sub">Choose a design, add the details, and see your invitation take shape.</p>
      </header>

      <CreateInvitationWorkspace
        design={design}
        signedIn={Boolean(user)}
        designs={DESIGNS.map(({ slug, name, category, newTemplate }) => ({
          slug,
          name,
          category,
          isNew: newTemplate,
        }))}
      />
    </main>
  );
}
