import { beforeEach, expect, it, vi } from 'vitest';
import { POST as reply } from '@/app/api/invitations/[id]/rsvp/route';
import { DELETE, PATCH, POST } from '@/app/api/invitations/[id]/guests/route';
import { GuestCard } from '@/app/i/[id]/guest-card';
import { buildInvitation } from '@/lib/defaults';
import { guestToken, REPLY_COOKIE } from '@/lib/guest-token';
import type { Guest, Invitation } from '@/lib/types';

const state = vi.hoisted(() => ({ invitation: undefined as Invitation | undefined, cookie: undefined as string | undefined, user: 'test-owner' }));
vi.mock('@/lib/store', () => ({
  getInvitation: async () => structuredClone(state.invitation),
  isExpiredInvitationDraft: async () => false,
  ownerPlan: async () => 'note',
  mutateInvitation: async (id: string, update: (invitation: Invitation) => void) => {
    const copy = structuredClone(state.invitation);
    if (!copy || copy.id !== id) return null;
    update(copy);
    state.invitation = copy;
    return structuredClone(copy);
  },
}));
vi.mock('@/lib/auth', () => ({
  currentUser: async () => ({ id: state.user, email: 'host@example.test' }),
  currentUserFromRequest: async () => ({ id: state.user, email: 'host@example.test' }),
  sessionSecret: async () => 'test-only-secret-for-local-unit-tests',
}));
vi.mock('@/lib/draft-access', () => ({ hasDraftAccess: async () => false }));
vi.mock('next/headers', () => ({ cookies: async () => ({
  get: () => ({ value: state.cookie }),
  getAll: () => state.cookie ? [{ name: 'gatherly_reply', value: state.cookie }] : [],
}) }));

const primary: Guest = {
  id: 'guest_ada', name: 'Ada', email: '', tag: '', status: 'yes', plusOnes: 0,
  adults: 1, children: 0, answers: {}, message: '', respondedAt: '2026-01-01',
};
const companion: Guest = {
  ...primary, id: 'guest_grace', name: 'Grace', companionOf: primary.id,
  checkedInAt: '2026-01-01', email: 'grace@example.test', answers: { food: 'Vegetarian' },
};

beforeEach(() => {
  const invitation = buildInvitation();
  invitation.ownerId = 'test-owner';
  invitation.guests = structuredClone([primary, companion]);
  invitation.settings = { ...invitation.settings, visibility: 'link-only', collectRsvp: true, headcount: false, allowPlusOnes: true, maxPlusOnes: 2 };
  state.invitation = invitation;
  state.cookie = undefined;
  state.user = 'test-owner';
});

function call(handler: typeof reply, method: string, endpoint: string, body?: Record<string, unknown>) {
  const { id } = state.invitation!;
  return handler(new Request(`http://localhost/api/invitations/${id}/${endpoint}`, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
}

async function signedReply(body: Record<string, unknown> = {}) {
  const { id } = state.invitation!;
  return call(reply, 'POST', 'rsvp', {
    name: primary.name, attending: 'yes', guestId: primary.id,
    guestToken: await guestToken(id, primary.id), ...body,
  });
}

it('leaves a saved named companion untouched when a signed guest changes only their reply details', async () => {
  state.invitation!.settings.maxPlusOnes = 0;
  const response = await signedReply({ message: 'Updated note' });
  expect(response.status).toBe(200);
  expect((await response.json()).replyCompanions).toEqual(['Grace']);
  expect(state.invitation!.guests[1]).toEqual(companion);
});

it('keeps an existing named companion when only the party count increases', async () => {
  const response = await signedReply({ plusOnes: 2 });
  expect(response.status).toBe(200);
  expect((await response.json()).replyCompanions).toEqual(['Grace', '']);
  expect(state.invitation!.guests[1]).toEqual(companion);
});

it('allows renaming a saved companion without shrinking the party when the host lowered the limit', async () => {
  state.invitation!.settings.maxPlusOnes = 0;
  const response = await signedReply({ plusOnes: 1, companions: ['Grace Hopper'] });
  expect(response.status).toBe(200);
  expect(state.invitation!.guests[1]).toEqual({ ...companion, name: 'Grace Hopper' });
});

it('reopens a new generic reply in the same browser without taking over a same-name row', async () => {
  const response = await call(reply, 'POST', 'rsvp', { name: primary.name, attending: 'maybe' });
  expect(response.status).toBe(200);
  const { guest, guestToken: token } = await response.json();
  const cookie = response.cookies.get(REPLY_COOKIE);
  expect(cookie).toMatchObject({ path: `/i/${state.invitation!.id}`, httpOnly: true, sameSite: 'lax' });
  expect(guest.id).not.toBe(primary.id);
  expect(state.invitation!.guests[0]).toEqual(primary);

  const card = async (g?: string) => (await GuestCard({ invitation: state.invitation!, id: state.invitation!.id, g })).props.viewer;
  expect((await card()).guest).toBeNull();
  state.cookie = cookie!.value;
  expect((await card()).guest).toMatchObject({ id: guest.id, status: 'maybe' });
  expect((await card(primary.id)).guest).toBeNull();
  const changed = await call(reply, 'POST', 'rsvp', { name: primary.name, attending: 'no', guestId: guest.id, guestToken: token });
  expect(changed.status).toBe(200);
  expect(changed.cookies.get(REPLY_COOKIE)).toBeUndefined();
  expect((await card()).guest).toMatchObject({ id: guest.id, status: 'no' });
  expect(state.invitation!.guests).toHaveLength(3);
});

it('edits guest details without touching the reply or party', async () => {
  const response = await call(PATCH, 'PATCH', 'guests', {
    guestId: primary.id, patch: { name: 'Ada Lovelace', email: 'ada@example.test', household: 'Lovelace' },
  });
  expect(response.status).toBe(200);
  expect((await response.json()).guests).toEqual(state.invitation!.guests);
  expect(state.invitation!.guests).toEqual([
    { ...primary, name: 'Ada Lovelace', email: 'ada@example.test', household: 'Lovelace' }, companion,
  ]);
});

it('rejects a blank guest name without changing the row', async () => {
  const response = await call(PATCH, 'PATCH', 'guests', { guestId: primary.id, patch: { name: '   ' } });
  expect(response.status).toBe(400);
  expect(state.invitation!.guests[0]).toEqual(primary);
});

it('returns the latest removed row so undo can restore its original personal link', async () => {
  const response = await call(DELETE, 'DELETE', `guests?guestId=${companion.id}`);
  expect(response.status).toBe(200);
  const { guests, removed } = await response.json();
  expect(guests).toEqual([primary]);
  expect(removed).toEqual(companion);
  expect((await call(POST, 'POST', 'guests', { restore: removed })).status).toBe(200);
  expect(state.invitation!.guests[1]).toEqual(companion);
});

it('does not allow an unrelated signed-in user to remove a guest', async () => {
  state.user = 'unrelated';
  expect((await call(DELETE, 'DELETE', `guests?guestId=${primary.id}`)).status).toBe(404);
  expect(state.invitation!.guests).toEqual([primary, companion]);
});
