export const DEFAULT_AUTH_DESTINATION = '/app';

// Only actual host-facing pages are useful after authentication. Validate the
// raw path (before URL normalization) and retain any task-specific query.
const STATIC_DESTINATIONS = new Set(['/create', '/app', '/app/create', '/app/designs', '/app/account']);
const APP_INVITATION = /^\/app\/i\/[\w-]+(?:\/(?:edit|guest|guests|manage|seating))?$/;
const HOST_INVITATION = /^\/host\/[\w-]+(?:\/(?:seating|checkin(?:\/report)?))?$/;

export function safeAuthDestination(value: unknown): string | undefined {
  // Browsers and routers can normalize backslashes and whitespace as URL syntax.
  if (typeof value !== 'string' || /[\\\s]/.test(value) || [...value].some((char) => char.charCodeAt(0) < 32)) return;
  const [path] = value.split(/[?#]/, 1);
  if (STATIC_DESTINATIONS.has(path) || APP_INVITATION.test(path) || HOST_INVITATION.test(path)) return value;
}

export function authPageHref(page: '/signin' | '/reset', next: string) {
  return next === DEFAULT_AUTH_DESTINATION ? page : `${page}?${new URLSearchParams({ next })}`;
}
