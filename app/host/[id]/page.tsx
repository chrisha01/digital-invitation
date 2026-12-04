import { Suspense } from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import HostDashboard from '@/components/HostDashboard';
import Loading from '@/components/Loading';
import PlanBadge from '@/components/PlanBadge';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import { canManage, isOwner } from '@/lib/access';
import { requireUser } from '@/lib/auth';
import { emailSetup } from '@/lib/email';
import { guestTokens } from '@/lib/guest-token';
import { smsSetup } from '@/lib/sms';
import { getInvitation, ownerPlan } from '@/lib/store';
import { textAllowance } from '@/lib/text-allowance';
import { momentsAllowed } from '@/lib/plan-caps';

export const dynamic = 'force-dynamic';

type Invitation = NonNullable<Awaited<ReturnType<typeof getInvitation>>>;

export default async function HostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The session check and the invitation fetch do not depend on each other, so
  // they run together instead of one round trip after the other.
  const [user, stored] = await Promise.all([requireUser(`/host/${id}`), getInvitation(id)]);
  if (!stored || !canManage(stored, user)) notFound();

  // Opening the dashboard sends nothing: there is no scheduler here, so a due
  // reminder goes out only when a host presses “Send due reminders”, which is a
  // request of its own. A view or a prefetch must not write or send.
  const headerList = await headers();
  const host = headerList.get('host');
  const proto = headerList.get('x-forwarded-proto') ?? 'http';
  const origin = host ? `${proto}://${host}` : '';

  return (
    <Suspense fallback={<Loading />}>
      <HostBoard
        stored={stored}
        origin={origin}
        role={isOwner(stored, user) ? 'owner' : 'collaborator'}
      />
    </Suspense>
  );
}

async function HostBoard({
  stored,
  origin,
  role,
}: {
  stored: Invitation;
  origin: string;
  role: 'owner' | 'collaborator';
}) {
  const sms = smsSetup();
  const email = emailSetup();
  // Personal links are signed, so the dashboard needs the signatures for the
  // guests it can copy links for.
  const guestLinks = await guestTokens(
    stored.id,
    stored.guests.map((guest) => guest.id),
  );
  // The owner's plan, the same one the guest routes enforce: the dashboard stops
  // offering the form at the ceiling instead of waiting for a 403.
  const plan = await ownerPlan(stored.ownerId);
  const allowance = await textAllowance(stored.ownerId, plan);
  return (
    <>
      <section className="host-camera-promo" aria-labelledby="camera-promo-title">
        <div>
          <p className="eyebrow">A Gatherly companion</p>
          <h2 id="camera-promo-title">Keep the moments between the photos.</h2>
          <p>Give guests a QR camera. Review their shots privately, then reveal one shared album.</p>
        </div>
        {momentsAllowed(plan) ? (
          <Link prefetch={false} className="btn btn-primary" href={`/api/invitations/${encodeURIComponent(stored.id)}/camera`}>
            Open Gatherly Moments
          </Link>
        ) : role === 'owner' ? (
          <PlanUpgrade
            plans={['suite']}
            reason="moments"
            plan={plan}
            className="btn btn-primary"
            label={<>Unlock Gatherly Moments <PlanBadge /></>}
          />
        ) : (
          <p className="m-meta">Gatherly Moments is included with Suite. Ask the invitation owner about upgrading.</p>
        )}
      </section>
      <HostDashboard
        inv={stored}
        plan={plan}
        guestLinks={guestLinks}
        sms={{ configured: Boolean(sms.provider), ...allowance }}
        mail={{ configured: Boolean(email.provider) }}
        role={role}
      />
    </>
  );
}
