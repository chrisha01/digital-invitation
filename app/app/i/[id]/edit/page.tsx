import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import ResponsiveInvitationEditor from '@/components/app/ResponsiveInvitationEditor';
import { canManage } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { getInvitation, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function AppEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, inv] = await Promise.all([requireUser(`/app/i/${id}/edit`), getInvitation(id)]);
  if (!inv || !canManage(inv, user)) notFound();

  // The design lock is the invitation owner's plan, the same one the save route
  // enforces, so a co-host cannot see designs the server would refuse.
  return (
    <>
      <DesignFonts />
      <ResponsiveInvitationEditor key={id} initial={inv} plan={await ownerPlan(inv.ownerId)} />
    </>
  );
}
