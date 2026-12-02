import type { PaidPlan } from './auth-destination';

const START_ERROR = 'Checkout could not be confirmed. Check Account before paying again.';

export async function requestCheckout(plan: PaidPlan): Promise<{ url: string } | { error: string; signIn?: true }> {
  try {
    const response = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ plan }),
    });
    if (response.status === 401) return { error: 'Please sign in to continue.', signIn: true };
    const body = await response.json();
    if (response.ok && typeof body?.url === 'string') {
      const url = new URL(body.url);
      if (url.protocol === 'https:' && !url.username && !url.password) return { url: url.href };
    }
    if (response.status === 503) return { error: 'Paid checkout is currently unavailable.' };
    if ((response.status === 409 || response.status === 502) && typeof body?.error === 'string') {
      return { error: body.error };
    }
    return { error: START_ERROR };
  } catch {
    return { error: START_ERROR };
  }
}
