import { notFound, redirect } from 'next/navigation';
import SeatingPlanEditor from '@/components/SeatingPlanEditor';
import { canManage } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { seatingAllowed } from '@/lib/plan-caps';
import { getInvitation, ownerPlan } from '@/lib/store';

export const dynamic = 'force-dynamic';

export default async function SeatingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, invitation] = await Promise.all([
    requireUser(`/host/${id}/seating`),
    getInvitation(id),
  ]);
  if (!invitation || !canManage(invitation, user)) notFound();
  // The same gate the save route applies: a Note invitation has no seating plan.
  if (!seatingAllowed(await ownerPlan(invitation.ownerId))) redirect(`/host/${id}`);
  return <SeatingPlanEditor inv={invitation} />;
}
