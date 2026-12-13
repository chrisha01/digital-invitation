import { beforeEach, expect, it, vi } from 'vitest';
import { DELETE, PATCH, POST } from '@/app/api/invitations/[id]/guests/route';
import { buildInvitation } from '@/lib/defaults';
import type { Invitation } from '@/lib/types';

const state = vi.hoisted(() => ({
  invitation: null as Invitation | null,
  user: null as { id: string } | null,
  draftAccess: true,
  ownerPlanId: undefined as string | null | undefined,
  ownerPlanCalls: 0,
}));

vi.mock('@/lib/auth', () => ({
  currentUserFromRequest: vi.fn(async () => state.user),
}));
vi.mock('@/lib/draft-access', () => ({
  hasDraftAccess: vi.fn(async (_request: Request, id: string) =>
    state.draftAccess && id === state.invitation?.id),
}));
vi.mock('@/lib/store', () => ({
  getInvitation: vi.fn(async () => structuredClone(state.invitation)),
  ownerPlan: vi.fn(async (ownerId: string | null | undefined) => {
    state.ownerPlanId = ownerId;
    state.ownerPlanCalls += 1;
    return 'note';
  }),
  mutateInvitation: vi.fn(async (id: string, update: (invitation: Invitation) => void) => {
    const current = state.invitation;
    if (!current || current.id !== id) return null;
    const next = structuredClone(current);
    update(next);
    state.invitation = next;
    return structuredClone(next);
  }),
}));

beforeEach(() => {
  state.invitation = buildInvitation();
  state.invitation.id = `inv_${'a'.repeat(32)}`;
  state.invitation.ownerId = undefined;
  state.invitation.guests = [];
  state.user = null;
  state.draftAccess = true;
  state.ownerPlanId = undefined;
  state.ownerPlanCalls = 0;
});

function call(
  handler: typeof POST | typeof PATCH | typeof DELETE,
  method: string,
  body?: Record<string, unknown>,
  query = '',
) {
  const id = state.invitation!.id;
  return handler(new Request(`http://localhost/api/invitations/${id}/guests${query}`, {
    method,
    headers: { cookie: `gatherly_draft_${id}=draft-proof` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });
}

it('lets the draft browser add, edit, and remove guests under the Note limit', async () => {
  const created = await call(POST, 'POST', { name: 'Ada', email: 'ada@example.test' });
  expect(created.status).toBe(200);
  const guest = (await created.json()).guests[0];
  expect(guest).toMatchObject({ name: 'Ada', email: 'ada@example.test' });
  expect(state.ownerPlanCalls).toBe(1);
  expect(state.ownerPlanId).toBeUndefined();

  const edited = await call(PATCH, 'PATCH', { guestId: guest.id, patch: { name: 'Ada Lovelace' } });
  expect(edited.status).toBe(200);
  expect((await edited.json()).guests[0].name).toBe('Ada Lovelace');

  const removed = await call(DELETE, 'DELETE', undefined, `?guestId=${encodeURIComponent(guest.id)}`);
  expect(removed.status).toBe(200);
  expect((await removed.json()).guests).toEqual([]);
});

it('keeps the Note plan guest cap on an anonymous draft', async () => {
  state.invitation!.guests = Array.from({ length: 20 }, (_, index) => ({
    id: `guest_${index}`,
    name: `Guest ${index}`,
    email: '',
    tag: '',
    status: 'invited' as const,
    plusOnes: 0,
    adults: 0,
    children: 0,
    answers: {},
    message: '',
    respondedAt: null,
  }));

  const response = await call(POST, 'POST', { name: 'One too many' });
  expect(response.status).toBe(403);
  expect(state.invitation!.guests).toHaveLength(20);
});

it('does not let a draft cookie manage an invitation already claimed by an account', async () => {
  state.invitation!.ownerId = 'account-owner';

  const response = await call(POST, 'POST', { name: 'Not authorized' });
  expect(response.status).toBe(404);
  expect(state.invitation!.guests).toEqual([]);
});
