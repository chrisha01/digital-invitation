'use client';

import { useRef, useState } from 'react';
import { authPageHref, checkoutDestination, type PaidPlan } from '@/lib/auth-destination';
import { requestCheckout } from '@/lib/checkout-client';

export default function CheckoutButton({ plan, label, className }: {
  plan: PaidPlan;
  label: string;
  className: string;
}) {
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function open() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    const result = await requestCheckout(plan);
    if ('url' in result) {
      window.location.assign(result.url);
    } else if (result.signIn) {
      window.location.assign(authPageHref('/signin', checkoutDestination(plan)));
    } else {
      setError(result.error);
    }
    // Also reset on navigation so returning with the Back button can retry.
    inFlight.current = false;
    setBusy(false);
  }

  return (
    <div className="checkout-action">
      <button className={className} type="button" onClick={() => void open()} disabled={busy}>
        {busy ? 'Opening checkout…' : label}
      </button>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  );
}
