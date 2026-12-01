import Link from 'next/link';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import SignOutButton from '@/components/SignOutButton';
import { forgetUser, getUserById, requireUser } from '@/lib/auth';
import { checkoutConfigured } from '@/lib/billing';
import { confirmCheckoutReturn } from '@/lib/checkout-return';
import {
  guestsOnPlan,
  PLAN_LABELS,
  paidPlansAbove,
  planCap,
  planKey,
  withinGuestLimit,
} from '@/lib/plan-caps';
import { cachedMyInvitations } from '@/lib/my-invitations';

export const dynamic = 'force-dynamic';

export default async function AppAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; cancelled?: string; checkout_id?: string }>;
}) {
  let user = await requireUser('/app/account');
  // The plan counts only what this account owns: co-hosting somebody else's
  // invitation does not spend a slot of your own.
  const saved = (await cachedMyInvitations(user.id, user.email)).filter(
    (invitation) => invitation.role === 'owner',
  );
  const { paid, cancelled, checkout_id: checkoutId } = await searchParams;

  // Back from Checkout: record the payment now through the same idempotent path
  // the webhook uses, then read the plan again past the short-lived user cache,
  // so this page cannot keep showing the plan and the offer that were just paid
  // for while the webhook is still on its way.
  if (paid) {
    await confirmCheckoutReturn(checkoutId, user.id);
    forgetUser(user.id);
    user = (await getUserById(user.id)) ?? user;
  }

  const plan = planKey(user.plan);
  const cap = planCap(plan);
  const atCap = saved.length >= cap;
  // The same guest rule the guest-list route enforces, read over what is saved.
  const atGuestLimit = saved.some((inv) => !withinGuestLimit(plan, inv.guestCount));
  const upgrades = paidPlansAbove(plan);
  const checkoutReady = checkoutConfigured();

  return (
    <main className="m-page m-page-account">
      <header className="m-head">
        <h1 className="m-title">Account</h1>
      </header>

      {paid ? (
        <div className="m-panel">
          <h2>Payment received</h2>
          {plan === 'note' ? (
            <p>
              The payment is in. Your plan shows up here as soon as the confirmation lands,
              usually within a few seconds — reload to see it.
            </p>
          ) : (
            <p>
              Thank you. This account is on the {PLAN_LABELS[plan]} plan, which holds {cap}{' '}
              {cap === 1 ? 'invitation' : 'invitations'} at a time. Nothing renews and there is
              nothing else to pay.
            </p>
          )}
        </div>
      ) : null}

      {cancelled ? (
        <div className="m-panel">
          <h2>Checkout closed</h2>
          <p>Nothing was charged and your plan has not changed.</p>
        </div>
      ) : null}

      <div className="m-panel">
        <p className="plan-badge">{PLAN_LABELS[plan]} plan</p>
        <h2>{user.name}</h2>
        <p>{user.email}</p>
        <p className="m-meta">
          {saved.length} of {cap} {cap === 1 ? 'invitation' : 'invitations'} used
        </p>
        {atCap ? (
          <p>
            That is everything this plan holds. Delete an invitation to start another, or{' '}
            {checkoutReady ? (
              <PlanUpgrade plans={upgrades} reason="invitations" />
            ) : (
              <Link href="/#pricing">see what a larger plan holds</Link>
            )}
          </p>
        ) : null}
        {saved.length > 0 && Number.isFinite(guestsOnPlan(plan)) ? (
          <p>
            {atGuestLimit
              ? `One of your invitations is over the ${PLAN_LABELS[plan]} limit of ${guestsOnPlan(plan)} guests.`
              : `The ${PLAN_LABELS[plan]} plan holds up to ${guestsOnPlan(plan)} guests on each invitation.`}{' '}
            A larger plan holds more.{' '}
            {checkoutReady ? (
              <PlanUpgrade plans={upgrades} reason="guests" plan={plan} />
            ) : (
              <Link href="/#pricing">see what a larger plan holds</Link>
            )}
          </p>
        ) : null}
        {saved.length === 0 ? (
          <p className="filter-empty">
            No invitations yet. Start one from a design and it will show up in your list.
          </p>
        ) : null}
      </div>

      {upgrades.length ? (
        <div className="m-panel">
          <h2>More invitations</h2>
          <p>
            A plan is paid once for this account and does not renew. {PLAN_LABELS[plan]} holds {cap}{' '}
            {cap === 1 ? 'invitation' : 'invitations'} at a time.
          </p>
          {checkoutReady ? (
            <PlanUpgrade plans={upgrades} />
          ) : (
            <p className="m-meta">
              Payments are not switched on yet. Get in touch and we will add the plan to your
              account by hand.
            </p>
          )}
        </div>
      ) : null}

      <div className="m-panel">
        <h2>Sign out</h2>
        <p>You will need to sign in again to see your invitations.</p>
        <SignOutButton next="/app" />
      </div>
    </main>
  );
}
