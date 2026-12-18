import Link from 'next/link';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import SignOutButton from '@/components/SignOutButton';
import type { Metadata } from 'next';
import { IconLabel } from '@/components/GatherlyIcon';
import { AccountConfirmations, AccountIdentity, AccountPreferences, AccountPrivacy } from '@/components/app/AccountSettings';
import { getAccountSettings } from '@/lib/account-settings';
import { forgetUser, getUserById, requireUser } from '@/lib/auth';
import { polarConfig } from '@/lib/billing';
import { bayadGateCheckoutConfigured } from '@/lib/bayadgate';
import { accountBayadGateCheckoutStatus, confirmBayadGateCheckoutReturn } from '@/lib/bayadgate-checkout';
import { accountCheckoutStatus } from '@/lib/polar-checkout';
import { confirmCheckoutReturn } from '@/lib/checkout-return';
import { isPolarCheckoutId } from '@/lib/polar-ids';
import {
  guestsOnPlan,
  PLAN_LABELS,
  paidPlansAbove,
  planCap,
  planKey,
  withinGuestLimit,
} from '@/lib/plan-caps';
import { myInvitations } from '@/lib/my-invitations';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { referrer: 'no-referrer', robots: { index: false, follow: false } };

export default async function AppAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string; cancelled?: string; checkout_id?: string; bayadgate_intent?: string; email_token?: string; delete_token?: string }>;
}) {
  const { paid, cancelled, checkout_id: checkoutId, bayadgate_intent: bayadGateIntent, email_token: emailToken, delete_token: deleteToken } = await searchParams;
  const validEmailToken = typeof emailToken === 'string' && /^[A-Za-z0-9_-]{43}$/.test(emailToken) ? emailToken : undefined;
  const validDeleteToken = typeof deleteToken === 'string' && /^[A-Za-z0-9_-]{43}$/.test(deleteToken) ? deleteToken : undefined;
  const confirmationQuery = new URLSearchParams();
  if (validEmailToken) confirmationQuery.set('email_token', validEmailToken);
  else if (validDeleteToken) confirmationQuery.set('delete_token', validDeleteToken);
  const paymentId = paid === '1' && isPolarCheckoutId(checkoutId) ? checkoutId : undefined;
  const paymentIntent = paid === '1' && typeof bayadGateIntent === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bayadGateIntent) ? bayadGateIntent : undefined;
  const destination = confirmationQuery.size ? '/app/account?' + confirmationQuery.toString()
    : paymentIntent ? `/app/account?paid=1&bayadgate_intent=${paymentIntent}`
      : paymentId ? `/app/account?paid=1&checkout_id=${paymentId}` : '/app/account';
  let user = await requireUser(destination);
  // The plan counts only what this account owns: co-hosting somebody else's
  // invitation does not spend a slot of your own.
  const saved = (await myInvitations(user.id)).filter(
    (invitation) => invitation.role === 'owner',
  );

  // Back from Checkout: record the payment now through the same idempotent path
  // the webhook uses, then read the plan again past the short-lived user cache,
  // so this page cannot keep showing the plan and the offer that were just paid
  // for while the webhook is still on its way.
  const payment = paymentIntent ? await confirmBayadGateCheckoutReturn(paymentIntent, user.id)
    : paymentId ? await confirmCheckoutReturn(paymentId, user.id) : null;
  const confirmed = payment === 'upgraded' || payment === 'recorded' || payment === 'duplicate';
  if (confirmed) {
    forgetUser(user.id);
    user = (await getUserById(user.id)) ?? user;
  }

  const bayadGatePending = await accountBayadGateCheckoutStatus(user.id);
  const legacyPending = bayadGatePending ? null : await accountCheckoutStatus(user.id, polarConfig());
  const pendingCheckout = bayadGatePending ?? (legacyPending ? { ...legacyPending, resumable: false } : null);
  // A status lookup can fulfill a previously pending payment.
  user = (await getUserById(user.id)) ?? user;
  const plan = planKey(user.plan);
  const cap = planCap(plan);
  const atCap = saved.length >= cap;
  const invitationsRemaining = Math.max(0, cap - saved.length);
  const invitationsUsed = Math.min(saved.length, cap);
  const invitationUsagePercent = Math.round((invitationsUsed / cap) * 100);
  // The same guest rule the guest-list route enforces, read over what is saved.
  const atGuestLimit = saved.some((inv) => !withinGuestLimit(plan, inv.guestCount));
  const upgrades = paidPlansAbove(plan);
  const checkoutReady = bayadGateCheckoutConfigured();
  const settings = await getAccountSettings(user.id);

  return (
    <main className="m-page m-page-account">
      <header className="m-head">
        <h1 className="m-title">Account</h1>
      </header>
      <AccountConfirmations key={validEmailToken || validDeleteToken || 'none'} emailToken={validEmailToken} deleteToken={validDeleteToken} />
      {settings && <AccountIdentity user={settings} />}

      {paid === '1' ? (
        <div className="m-panel">
          <h2>{confirmed ? 'Payment received' : 'Payment not yet confirmed'}</h2>
          {confirmed ? (
            <p>Thank you. This account is on the {PLAN_LABELS[plan]} plan. Nothing renews.</p>
          ) : (
            <p>If you completed checkout, wait a moment and reload this page. Don’t pay again while confirmation is pending.</p>
          )}
        </div>
      ) : null}

      {pendingCheckout ? (
        <div className="m-panel">
          <h2>{PLAN_LABELS[pendingCheckout.plan]} checkout in progress</h2>
          <p>If you already paid, wait for confirmation before starting another payment.</p>
          {pendingCheckout.resumable ? (
            <p><Link href={`/app/checkout/${pendingCheckout.plan}`}>Resume checkout</Link></p>
          ) : (
            <p>If the payment stays unconfirmed, contact support before trying again.</p>
          )}
        </div>
      ) : null}

      {cancelled ? (
        <div className="m-panel">
          <h2>Checkout closed</h2>
          <p>If you completed a payment, check your payment receipt and the plan shown below.</p>
        </div>
      ) : null}

      <div className="m-panel">
        <p className="plan-badge">{PLAN_LABELS[plan]} plan</p>
        <h2><IconLabel name="layers">Plan and usage</IconLabel></h2>
        <div className="m-account-usage">
          <div className="m-account-usage-copy">
            <span>{saved.length} of {cap} {cap === 1 ? 'invitation' : 'invitations'} used</span>
            <span>{invitationsRemaining > 0
              ? `${invitationsRemaining} available`
              : 'Plan limit reached'}</span>
          </div>
          <div
            className="m-account-usage-track"
            role="progressbar"
            aria-label="Invitations used"
            aria-valuemin={0}
            aria-valuemax={cap}
            aria-valuenow={invitationsUsed}
            aria-valuetext={`${saved.length} of ${cap} invitations used`}
          >
            <span className="m-account-usage-fill" style={{ width: `${invitationUsagePercent}%` }} />
          </div>
        </div>
        {atCap ? (
          <p>
            That is everything this plan holds. Delete an invitation to start another.
            {upgrades.length ? (
              <>
                {' '}Or{' '}
                {checkoutReady ? (
                  <PlanUpgrade plans={upgrades} reason="invitations" />
                ) : (
                  <Link href="#plan-options">see upgrade availability</Link>
                )}
              </>
            ) : null}
          </p>
        ) : null}
        {saved.length > 0 && Number.isFinite(guestsOnPlan(plan)) ? (
          <p>
            {atGuestLimit
              ? `One of your invitations is over the ${PLAN_LABELS[plan]} limit of ${guestsOnPlan(plan)} guests.`
              : `The ${PLAN_LABELS[plan]} plan holds up to ${guestsOnPlan(plan)} guests on each invitation.`}
            {upgrades.length ? (
              <>
                {' '}A larger plan holds more.{' '}
                {checkoutReady ? (
                  <PlanUpgrade plans={upgrades} reason="guests" plan={plan} />
                ) : (
                  <Link href="#plan-options">see upgrade availability</Link>
                )}
              </>
            ) : <>{' '}You’re on the highest available plan.</>}
          </p>
        ) : null}
        {saved.length === 0 ? (
          <p className="filter-empty">
            No invitations yet. Start one from a design and it will show up in your list.
          </p>
        ) : null}
      </div>

      {upgrades.length ? (
        <div className="m-panel" id="plan-options">
          <h2>More invitations</h2>
          <p>
            A plan is paid once for this account and does not renew. {PLAN_LABELS[plan]} holds {cap}{' '}
            {cap === 1 ? 'invitation' : 'invitations'} at a time.
          </p>
          {checkoutReady ? (
            <PlanUpgrade plans={upgrades} />
          ) : (
            <p className="m-meta">
              Online upgrades are unavailable right now. Your current plan and limits remain active.
            </p>
          )}
        </div>
      ) : null}

      {settings && <AccountPreferences timeZone={settings.timeZone} zones={['UTC', ...Intl.supportedValuesOf('timeZone')]} />}
      <AccountPrivacy />

      <section className="m-account-actions" aria-label="Account actions">
        <div>
          <h2><IconLabel name="logout">Sign out</IconLabel></h2>
          <p>You will need to sign in again to see your invitations.</p>
        </div>
        <div className="m-account-signout">
          <SignOutButton next="/app" />
        </div>
      </section>
    </main>
  );
}
