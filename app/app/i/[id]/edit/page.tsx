import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import ResponsiveInvitationEditor from '@/components/app/ResponsiveInvitationEditor';
import { canManage } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { getInvitation, ownerPlan } from '@/lib/store';
import { privateImageUrl } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export default async function AppEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, inv] = await Promise.all([requireUser(`/app/i/${id}/edit`), getInvitation(id)]);
  if (!inv || !canManage(inv, user)) notFound();

  // Existing invitations may still store direct public object URLs. Present
  // them through the same app route so they keep working after the bucket is
  // made private; saving the design naturally persists the rewritten URLs.
  const initial = {
    ...inv,
    card: {
      ...inv.card,
      photo: inv.card.photo ? privateImageUrl(inv.card.photo) : inv.card.photo,
      portrait: inv.card.portrait ? privateImageUrl(inv.card.portrait) : inv.card.portrait,
    },
    backdrop: {
      ...inv.backdrop,
      image: inv.backdrop.image ? privateImageUrl(inv.backdrop.image) : inv.backdrop.image,
    },
  };

  // The design lock is the invitation owner's plan, the same one the save route
  // enforces, so a co-host cannot see designs the server would refuse.
  return (
    <>
      <DesignFonts />
      <ResponsiveInvitationEditor key={id} initial={initial} plan={await ownerPlan(inv.ownerId)} />
    </>
  );
}
