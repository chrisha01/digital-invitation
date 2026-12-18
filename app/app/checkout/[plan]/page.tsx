import Link from 'next/link';
import { notFound } from 'next/navigation';
import CheckoutButton from '@/components/CheckoutButton';
import { requireUser } from '@/lib/auth';
import { checkoutDestination } from '@/lib/auth-destination';
import { bayadGateCheckoutConfigured } from '@/lib/bayadgate';
import { money, PLAN_LABELS, PLAN_PRICES, paidPlansAbove } from '@/lib/plan-caps';

export default async function CheckoutPage({ params, searchParams }: {
  params: Promise<{ plan: string }>;
  searchParams: Promise<{ retry?: string }>;
}) {
  const { plan } = await params;
  if (plan !== 'letter' && plan !== 'suite') notFound();
  const user = await requireUser(checkoutDestination(plan));
  const { retry } = await searchParams;
  const eligible = paidPlansAbove(user.plan).includes(plan);

  return (
    <main className="m-page">
      <header className="m-head"><h1 className="m-title">{PLAN_LABELS[plan]} checkout</h1></header>
      <div className="m-panel">
        {!eligible ? <p>Your account already has this plan or a higher one.</p> : !bayadGateCheckoutConfigured() ? (
          <p>Paid checkout is currently unavailable.</p>
        ) : (
          <>
            {retry === '1' ? <p role="status">Checkout didn’t open. You can try again below.</p> : null}
            <p>{money(PLAN_PRICES[plan])} PHP · One-time payment. Review your total on BayadGate before you pay.</p>
            <CheckoutButton plan={plan} label={`Continue to ${PLAN_LABELS[plan]} checkout`} className="btn btn-primary" />
          </>
        )}
        <p><Link href="/app/account#plan-options">Back to plan options</Link></p>
      </div>
    </main>
  );
}
