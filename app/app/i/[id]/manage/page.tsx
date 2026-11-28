import { notFound } from 'next/navigation';
import AppManage from '@/components/app/AppManage';
import { canManage, isOwner } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { emailSetup } from '@/lib/email';
import { smsSetup } from '@/lib/sms';
import { getInvitation, ownerPlan } from '@/lib/store';
import { textAllowance } from '@/lib/text-allowance';

export const dynamic = 'force-dynamic';

export default async function AppManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, inv] = await Promise.all([
    requireUser(`/app/i/${id}/manage`),
    getInvitation(id),
  ]);
  if (!inv || !canManage(inv, user)) notFound();

  // The plan and the month's text allowance are the same facts the send routes
  // enforce, read here so the screen can say no before a request is made.
  const plan = await ownerPlan(inv.ownerId);
  const allowance = await textAllowance(inv.ownerId, plan);
  const sms = smsSetup();
  const mail = emailSetup();

  return (
    <AppManage
      initial={inv}
      plan={plan}
      sms={{ configured: Boolean(sms.provider), ...allowance }}
      mail={{ configured: Boolean(mail.provider) }}
      role={isOwner(inv, user) ? 'owner' : 'collaborator'}
    />
  );
}
