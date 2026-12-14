import { notFound } from 'next/navigation';
import DesignFonts from '@/components/DesignFonts';
import ResponsiveInvitationEditor from '@/components/app/ResponsiveInvitationEditor';
import { canManage } from '@/lib/access';
import { readSession, SESSION_COOKIE } from '@/lib/auth';
import { getInvitation, ownerPlan } from '@/lib/store';
import { privateImageUrl } from '@/lib/storage';
import { hasDraftAccess } from '@/lib/draft-access';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function AppEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const jar = await cookies();
  const [user, inv] = await Promise.all([
    readSession(jar.get(SESSION_COOKIE)?.value),
    getInvitation(id),
  ]);
  const draftRequest = new Request('http://localhost', {
    headers: { cookie: jar.getAll().map(({ name, value }) => `${name}=${value}`).join('; ') },
  });
  if (!inv || (!canManage(inv, user) && !(await hasDraftAccess(draftRequest, id)))) notFound();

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
    event: {
      ...inv.event,
      guestInfo: inv.event.guestInfo
        ? {
            ...inv.event.guestInfo,
            registryImage: inv.event.guestInfo.registryImage
              ? privateImageUrl(inv.event.guestInfo.registryImage)
              : inv.event.guestInfo.registryImage,
          }
        : undefined,
    },
  };
  const plan = await ownerPlan(inv.ownerId);

  // The design lock is the invitation owner's plan, the same one the save route
  // enforces, so a co-host cannot see designs the server would refuse.
  return (
    <>
      <DesignFonts />
      <ResponsiveInvitationEditor key={id} initial={initial} plan={plan} />
    </>
  );
}
