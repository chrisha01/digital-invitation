export const DEFAULT_AUTH_DESTINATION = '/app';

// Only actual host-facing pages are useful after authentication. Validate the
// raw path (before URL normalization) and retain any task-specific query.
const STATIC_DESTINATIONS = new Set(['/create', '/app', '/app/create', '/app/designs', '/app/account']);
const APP_INVITATION = /^\/app\/i\/[\w-]+(?:\/(?:edit|guest|guests|manage|seating))?$/;
const CO_HOST_INVITATION = /^\/co-host\/[\w-]+\?token=[0-9a-f-]{36}\.[0-9]{1,15}\.[A-Za-z0-9_-]{43}$/;
const HOST_INVITATION = /^\/host\/[\w-]+(?:\/(?:seating|checkin(?:\/report)?))?$/;

export type PaidPlan = 'letter' | 'suite';

export function checkoutDestination(plan: PaidPlan) {
  return `/app/checkout/${plan}`;
}

export function checkoutPlanFromDestination(value: string): PaidPlan | undefined {
  if (value === checkoutDestination('letter')) return 'letter';
  if (value === checkoutDestination('suite')) return 'suite';
}

export function safeAuthDestination(value: unknown, { allowCoHost = false } = {}): string | undefined {
  // Browsers and routers can normalize backslashes and whitespace as URL syntax.
  if (typeof value !== 'string' || /[\\\s]/.test(value) || [...value].some((char) => char.charCodeAt(0) < 32)) return;
  if (value === '/admin' || value === '/admin/moderation' || /^\/event-page\/[\w-]+$/.test(value)) return value;
  if (checkoutPlanFromDestination(value) || (allowCoHost && CO_HOST_INVITATION.test(value))) return value;
  const [path] = value.split(/[?#]/, 1);
  if (STATIC_DESTINATIONS.has(path) || APP_INVITATION.test(path) || HOST_INVITATION.test(path)) return value;
}

export function authPageHref(page: '/signin' | '/reset', next: string) {
  // A co-host proof is for sign-in only, never a password-reset email.
  if (next === DEFAULT_AUTH_DESTINATION || (page === '/reset' && CO_HOST_INVITATION.test(next))) return page;
  return `${page}?${new URLSearchParams({ next })}`;
}
