import * as SecureStore from 'expo-secure-store';
import type { EventSuggestion } from '../../lib/ai-event';

export type User = { id: string; name: string; email: string; plan: 'note' | 'letter' | 'suite' };
export type Invitation = {
  id: string; title: string; startsAt: string | null; location: string | null;
  role: 'owner' | 'co-host'; guestCount?: number; repliedCount?: number; yesCount?: number; checkedIn?: number;
  updatedAt?: string; host?: string; occasion?: string; timeZone?: string; address?: string;
  visibility?: 'link-only' | 'private' | 'public';
  designSlug?: string; ownerName?: string; plan?: User['plan'];
};
export type PlanOffer = { key: User['plan']; name: string; amount: string; blurb: string; features: string[] };
export type InvitationInput = {
  title: string; startsAt: string | null; timeZone: string; location: string; address: string; host: string; occasion: string;
  design?: string;
  description?: string; dressCode?: string; giftNote?: string;
};
export type PublicEvent = {
  id: string; title: string; host: string; startsAt: string | null; area: string; background: string;
};
export type HostNotification = {
  id: string; invitationId: string; invitationTitle: string; guestName: string;
  status: 'yes' | 'no' | 'maybe'; createdAt: string; readAt: string | null;
};

const sessionKey = 'gatherly.mobile.session';
const rawOrigin = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

function origin(): string {
  if (!rawOrigin) throw new Error('Set EXPO_PUBLIC_API_URL in mobile/.env.local to connect to Gatherly.');
  let url: URL;
  try { url = new URL(rawOrigin); } catch { throw new Error('EXPO_PUBLIC_API_URL must be a valid origin.'); }
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(__DEV__ && url.protocol === 'http:'))) {
    throw new Error('Use an HTTPS API origin, or a local HTTP origin during development.');
  }
  return url.origin;
}

export function apiOrigin(): string { return origin(); }
export function readToken() { return SecureStore.getItemAsync(sessionKey); }
export function saveToken(token: string) { return SecureStore.setItemAsync(sessionKey, token); }
export function clearToken() { return SecureStore.deleteItemAsync(sessionKey); }

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function request<T>(path: string, options: { token?: string; body?: unknown; signal?: AbortSignal; method?: 'POST' | 'PATCH' | 'DELETE'; timeoutMs?: number } = {}): Promise<T> {
  const { token, body, signal, method, timeoutMs = 20000 } = options;
  const url = origin() + path;
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel);
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const response = await fetch(url, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    // The server may use a cookie for its sign-in rate limiter on local hosts.
    credentials: 'include',
    signal: controller.signal,
    });
    const data = await response.json().catch((error: unknown) => {
      if (controller.signal.aborted) throw error;
      return null;
    }) as (T & { error?: string }) | null;
    if (!response.ok) throw new ApiError(data?.error || 'Gatherly could not complete the request.', response.status);
    if (!data) throw new ApiError('Gatherly returned an unexpected response.', response.status);
    return data;
  } catch (error: unknown) {
    if (signal?.aborted) {
      const aborted = new Error('Request cancelled.');
      aborted.name = 'AbortError';
      throw aborted;
    }
    if (timedOut) throw new Error('Gatherly took too long to respond. Please try again.');
    if (error instanceof ApiError) throw error;
    throw new Error('Could not reach Gatherly. Check your connection and API address.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

export const api = {
  eventSuggestion: (token: string | undefined, prompt: string, timeZone: string) =>
    request<{ suggestion: EventSuggestion }>('/api/ai/event-suggestion', { token, body: { prompt, timeZone, aiConsent: true }, timeoutMs: 45000 }),
  pushDevice: async (token: string | null, device: string, removalKey?: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      return await request<{ ok: boolean; removalKey?: string }>('/api/mobile/notifications/device', {
        token: token || undefined, body: { token: device, ...(removalKey ? { removalKey } : {}) },
        method: removalKey ? 'DELETE' : 'POST', signal: controller.signal,
      });
    } finally { clearTimeout(timer); }
  },
  notifications: (token: string, signal?: AbortSignal) =>
    request<{ notifications: HostNotification[]; unreadCount: number }>('/api/mobile/notifications', { token, signal }),
  readNotifications: (token: string, selection: { id: string } | { all: true }) =>
    request<{ unreadCount: number }>('/api/mobile/notifications', { token, body: selection, method: 'PATCH' }),
  accountSecurity: (token: string, body: { action: 'password'; currentPassword: string; newPassword: string } | { action: 'email'; email: string } | { action: 'delete' | 'verify' }) =>
    request<{ ok?: boolean; token?: string }>('/api/mobile/account/security', { token, body }),
  plans: (token: string) => request<{ plan: User['plan']; plans: PlanOffer[]; checkoutAvailable: boolean }>('/api/mobile/plans', { token }),
  checkout: (token: string, plan: 'letter' | 'suite') => request<{ url: string; returnOrigin: string | null }>('/api/mobile/checkout', { token, body: { plan } }),
  confirmCheckout: (token: string, intent: string) => request<{ confirmed: boolean }>('/api/mobile/checkout/confirm', { token, body: { intent } }),
  signIn: (email: string, password: string) => request<{ token: string; user: User }>('/api/mobile/session', { body: { email, password } }),
  session: (token: string) => request<{ user: User }>('/api/mobile/session', { token }),
  invitations: (token: string, signal?: AbortSignal) => request<{ invitations: Invitation[] }>('/api/mobile/invitations', { token, signal }),
  invitation: (id: string, token: string, signal?: AbortSignal) => request<{ invitation: Invitation }>(`/api/mobile/invitations/${encodeURIComponent(id)}`, { token, signal }),
  eventPageProgress: (id: string, token: string, signal?: AbortSignal) =>
    request<{ allowed: boolean; published: boolean }>(`/api/mobile/invitations/${encodeURIComponent(id)}/event-page`, { token, signal }),
  createInvitation: (input: InvitationInput, token: string) =>
    request<{ invitation: Invitation }>('/api/mobile/invitations', { token, body: input }),
  updateInvitation: (id: string, input: Partial<InvitationInput>, token: string) =>
    request<{ invitation: Invitation }>(`/api/mobile/invitations/${encodeURIComponent(id)}`, { token, body: input, method: 'PATCH' }),
  explore: (city: string, offset: number, signal?: AbortSignal, token?: string | null) => {
    const params = new URLSearchParams();
    if (city.trim()) params.set('city', city.trim());
    if (offset) params.set('offset', String(offset));
    return request<{ events: PublicEvent[]; hasMore: boolean }>(`/api/discover/events?${params.toString()}`, { signal, token: token || undefined });
  },
};
