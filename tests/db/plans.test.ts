import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Next's data cache only exists inside a request; the store clears it after a
// write. Everything here happens before that call.
vi.mock('next/cache', () => ({ revalidateTag: () => {}, unstable_cache: (fn: unknown) => fn }));

// The create and guest routes ask who is signed in; these tests drive them
// directly. The reply route needs a secret to sign its rate-limit cookie.
// Keep the real exports (a reminder looks its owner up for the reply-to), and
// override only the two the tests control.
vi.mock('@/lib/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth')>();
  return {
    ...actual,
    currentUser: vi.fn(),
    readSession: vi.fn(() => currentUser()),
    sessionSecret: async () => 'plan-test-session-secret',
  };
});

import { DELETE as removeGuest, PATCH as editGuest, POST as addGuest } from '@/app/api/invitations/[id]/guests/route';
import { POST as addReminder, PUT as sendDueReminders } from '@/app/api/invitations/[id]/reminders/route';
import { POST as sendTexts } from '@/app/api/invitations/[id]/texts/route';
import { PUT as putSeating } from '@/app/api/invitations/[id]/seating/route';
import { POST as mergeGuests } from '@/app/api/invitations/[id]/guests/merge/route';
import { PUT as saveInvitation } from '@/app/api/invitations/[id]/route';
import { POST as rsvp } from '@/app/api/invitations/[id]/rsvp/route';
import { POST } from '@/app/api/invitations/route';
import { currentUser, type SessionUser } from '@/lib/auth';
import { acceptCoHostGrant, addCoHostGrant } from '@/lib/co-host-grants';
import { getPool } from '@/lib/db';
import { buildInvitation } from '@/lib/defaults';
import { DESIGNS } from '@/lib/designs';
import { guestToken } from '@/lib/guest-token';
import {
  LETTER_GUEST_LIMIT,
  NOTE_DESIGN_LIMIT,
  NOTE_GUEST_LIMIT,
  PLAN_CAPS,
  PLAN_TEXT_ALLOWANCE,
  type PlanKey,
} from '@/lib/plan-caps';
import {
  deleteInvitation,
  getInvitation,
  mutateInvitation,
  putInvitationWithinCap,
  settleTextSlot,
  reserveTexts,
  textUsageThisMonth,
  hasManageableInvitation,
} from '@/lib/store';
import type { Guest, Invitation } from '@/lib/types';

const connection = process.env.DATABASE_URL?.trim() ?? '';
const database = (() => {
  try {
    return new URL(connection).pathname.replace(/^\//, '');
  } catch {
    return '';
  }
})();

// These tests write accounts, so they may only ever point at a database that is
// obviously disposable.
if (!database.endsWith('_test')) {
  throw new Error(
    `Refusing to run the plan tests against "${database || 'no database'}". ` +
      'Set DATABASE_URL to a database whose name ends in _test, apply db/migrations, and run again.',
  );
}

let counter = 0;

/** An account on the plan, written straight to the table the route reads. */
async function makeUser(plan: PlanKey): Promise<SessionUser> {
  counter += 1;
  const id = `user_plantest_${Date.now()}_${counter}`;
  const email = `${id}@plan-test.invalid`;
  const now = new Date().toISOString();

  await getPool().query(
    `insert into users (id, name, email, salt, hash, created_at, password_changed_at, plan)
     values ($1, $2, $3, 'salt', 'hash', $4, $4, $5)`,
    [id, 'Plan Test', email, now, plan],
  );

  return { id, name: 'Plan Test', email, createdAt: now, emailVerified: true, sessionVersion: now, plan };
}

/** These tests start after acceptance; the acceptance route is covered in co-hosts.test.ts. */
async function grantCoHost(id: string, owner: SessionUser, cohost: SessionUser) {
  const added = await addCoHostGrant(id, owner.id, cohost.email);
  if (!added || !('grant' in added)) throw new Error('Could not create pending co-host fixture');
  expect(await acceptCoHostGrant(id, cohost, added.grant.nonce, Date.now() + 60_000)).toBe(true);
}

/** One create, the way the route does it. Null means the cap refused it. */
async function attempt(user: SessionUser): Promise<Invitation | null> {
  const invitation = buildInvitation();
  invitation.ownerId = user.id;
  const created = await putInvitationWithinCap(invitation, PLAN_CAPS[user.plan]);
  return created ? invitation : null;
}

async function owned(user: SessionUser): Promise<number> {
  const { rows } = await getPool().query<{ total: number }>(
    'select count(*)::int as total from invitations where owner_id = $1',
    [user.id],
  );
  return rows[0].total;
}

function createRequest(body: Record<string, unknown> = {}): NextRequest {
  return new NextRequest('http://localhost/api/invitations', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** A stored invitation owned by this account, already carrying a guest list. */
async function seedOwned(user: SessionUser, guests: number): Promise<Invitation> {
  const invitation = buildInvitation();
  invitation.ownerId = user.id;
  invitation.guests = Array.from({ length: guests }, (_, index): Guest => ({
    id: `guest_${index + 1}`,
    name: `Guest ${index + 1}`,
    email: `guest${index + 1}@plan-test.invalid`,
    tag: '',
    status: 'invited',
    plusOnes: 0,
    adults: 0,
    children: 0,
    answers: {},
    message: '',
    respondedAt: null,
  }));
  expect(await putInvitationWithinCap(invitation, PLAN_CAPS[user.plan])).toBe(true);
  return invitation;
}

function jsonRequest(path: string, body: Record<string, unknown>): Request {
  return new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function putRequest(path: string, body: Record<string, unknown>): Request {
  return new Request(`http://localhost${path}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  const pool = getPool();
  await pool.query("delete from invitations where owner_id like 'user_plantest_%'");
  await pool.query("delete from users where id like 'user_plantest_%'");
});

afterAll(async () => {
  await getPool().end();
});

describe('the invitation cap', () => {
  it('stops a Note account at one invitation', async () => {
    const user = await makeUser('note');

    expect(await attempt(user)).not.toBeNull();
    expect(await attempt(user)).toBeNull();
    expect(await owned(user)).toBe(1);
    expect(await hasManageableInvitation(user.id)).toBe(true);
  });

  it('frees a slot when an invitation is deleted', async () => {
    const user = await makeUser('note');
    const first = await attempt(user);
    expect(first).not.toBeNull();
    expect(await attempt(user)).toBeNull();

    await deleteInvitation(first!.id);

    expect(await attempt(user)).not.toBeNull();
    expect(await owned(user)).toBe(1);
  });

  it('lets a Letter account hold three and no more', async () => {
    const user = await makeUser('letter');

    for (let index = 0; index < 3; index += 1) expect(await attempt(user)).not.toBeNull();
    expect(await attempt(user)).toBeNull();
    expect(await owned(user)).toBe(3);
  });

  it('does not let two simultaneous taps jump the last slot', async () => {
    const user = await makeUser('note');
    const results = await Promise.all([attempt(user), attempt(user)]);

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await owned(user)).toBe(1);
  });

  it('leaves everything an over-cap account already has alone', async () => {
    const suite = await makeUser('suite');

    const made: Invitation[] = [];
    for (let index = 0; index < 4; index += 1) {
      const invitation = await attempt(suite);
      expect(invitation).not.toBeNull();
      made.push(invitation!);
    }

    // Downgraded after the invitations exist: reading and editing still work,
    // only the next create is refused.
    const note: SessionUser = { ...suite, plan: 'note' };
    expect(await attempt(note)).toBeNull();

    await mutateInvitation(made[0].id, (invitation) => {
      invitation.title = 'Renamed after the downgrade';
    });
    expect((await getInvitation(made[0].id))?.title).toBe('Renamed after the downgrade');
    expect(await owned(suite)).toBe(4);
  });
});

describe('the create route', () => {
  it('creates once, then refuses with the plan and the cap', async () => {
    const user = await makeUser('note');
    vi.mocked(currentUser).mockResolvedValue(user);

    expect(await hasManageableInvitation(user.id)).toBe(false);
    const first = await POST(createRequest());
    expect(first.status).toBe(201);
    // One request, one row: the cap check and the insert are the same call.
    expect(await owned(user)).toBe(1);

    const second = await POST(createRequest());
    expect(second.status).toBe(403);
    const body = (await second.json()) as { error: string; plan: string; cap: number };
    expect(body.plan).toBe('note');
    expect(body.cap).toBe(1);
    expect(body.error).toMatch(/Note plan holds 1 invitation/);
  });

  it('turns a signed-out create away before counting anything', async () => {
    vi.mocked(currentUser).mockResolvedValue(null);

    const response = await POST(createRequest());
    expect(response.status).toBe(401);
  });
});

describe('the free-plan design limit', () => {
  it('refuses a design past the fifth on the free plan', async () => {
    const user = await makeUser('note');
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await POST(
      createRequest({ design: DESIGNS[NOTE_DESIGN_LIMIT].slug }),
    );

    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: string; reason: string; cap: number };
    expect(body.reason).toBe('designs');
    expect(body.cap).toBe(NOTE_DESIGN_LIMIT);
    expect(body.error).toMatch(/opens 5 designs/);
    // Refused before the cap path, so nothing was written.
    expect(await owned(user)).toBe(0);
  });

  it('starts the fifth design itself', async () => {
    const user = await makeUser('note');
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await POST(
      createRequest({ design: DESIGNS[NOTE_DESIGN_LIMIT - 1].slug }),
    );

    expect(response.status).toBe(201);
    const body = (await response.json()) as { invitation: Invitation };
    expect(body.invitation.designSlug).toBe(DESIGNS[NOTE_DESIGN_LIMIT - 1].slug);
  });

  it('opens every design on a paid plan', async () => {
    const user = await makeUser('letter');
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await POST(createRequest({ design: DESIGNS[DESIGNS.length - 1].slug }));

    expect(response.status).toBe(201);
    const body = (await response.json()) as { invitation: Invitation };
    expect(body.invitation.designSlug).toBe(DESIGNS[DESIGNS.length - 1].slug);
  });

  it('refuses a locked design written through a save, not just a create', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, 0);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await saveInvitation(
      putRequest(`/api/invitations/${invitation.id}`, {
        ...invitation,
        designSlug: DESIGNS[NOTE_DESIGN_LIMIT].slug,
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(403);
    const body = (await response.json()) as { reason: string; cap: number };
    expect(body.reason).toBe('designs');
    expect(body.cap).toBe(NOTE_DESIGN_LIMIT);
    // The stored invitation still wears the design it was created with.
    expect((await getInvitation(invitation.id))?.designSlug).toBe(invitation.designSlug);
  });

  it('still saves the editor while the design stays the same', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, 0);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await saveInvitation(
      putRequest(`/api/invitations/${invitation.id}`, {
        ...invitation,
        title: 'Renamed from the editor',
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(200);
    expect((await getInvitation(invitation.id))?.title).toBe('Renamed from the editor');
  });
});

describe('the free-plan guest limit', () => {
  it('refuses a sixth guest on a Note invitation', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await addGuest(
      jsonRequest(`/api/invitations/${invitation.id}/guests`, { name: 'Sixth Guest' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(403);
    const body = (await response.json()) as { reason: string; cap: number };
    expect(body.reason).toBe('guests');
    expect(body.cap).toBe(NOTE_GUEST_LIMIT);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT);
  });

  it('takes the fifth guest', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT - 1);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await addGuest(
      jsonRequest(`/api/invitations/${invitation.id}/guests`, { name: 'Fifth Guest' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(200);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT);
  });

  it('uses the owner plan even when a co-host is on a larger plan', async () => {
    const owner = await makeUser('note');
    const helper = await makeUser('letter');
    const invitation = await seedOwned(owner, NOTE_GUEST_LIMIT);
    await grantCoHost(invitation.id, owner, helper);
    vi.mocked(currentUser).mockResolvedValue(helper);

    const response = await addGuest(
      jsonRequest(`/api/invitations/${invitation.id}/guests`, { name: 'Sixth Guest' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(403);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT);
  });

  it('does not let a merge undo smuggle a guest past the cap', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await mergeGuests(
      jsonRequest(`/api/invitations/${invitation.id}/guests/merge`, {
        undo: {
          from: { id: 'guest_forged', name: 'Forged Guest' },
          into: { id: 'guest_1', name: 'Guest 1' },
          index: 0,
        },
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    // Refused like any other undo that no longer applies, and nothing is added.
    expect(response.status).toBe(409);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT);
  });

  it('still undoes a real merge at the cap', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT);
    vi.mocked(currentUser).mockResolvedValue(user);

    const merged = await mergeGuests(
      jsonRequest(`/api/invitations/${invitation.id}/guests/merge`, {
        fromId: 'guest_1',
        intoId: 'guest_2',
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );
    expect(merged.status).toBe(200);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT - 1);

    const { undo } = (await merged.json()) as { undo: Record<string, unknown> };
    const back = await mergeGuests(
      jsonRequest(`/api/invitations/${invitation.id}/guests/merge`, { undo }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(back.status).toBe(200);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT);
  });

  it('lets a Letter invitation take a sixth guest', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await addGuest(
      jsonRequest(`/api/invitations/${invitation.id}/guests`, { name: 'Sixth Guest' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(200);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT + 1);
  });

  it('refuses the guest past the Letter limit', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, LETTER_GUEST_LIMIT);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await addGuest(
      jsonRequest(`/api/invitations/${invitation.id}/guests`, { name: 'Extra Guest' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(403);
    const body = (await response.json()) as { reason: string; cap: number };
    expect(body.reason).toBe('guests');
    expect(body.cap).toBe(LETTER_GUEST_LIMIT);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(LETTER_GUEST_LIMIT);
  });

  it('refuses a public reply that would add a sixth guest', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT);

    const response = await rsvp(
      jsonRequest(`/api/invitations/${invitation.id}/rsvp`, {
        name: 'Walk-in Guest',
        attending: 'yes',
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(409);
    const body = (await response.json()) as { error: string };
    expect(body.error).toMatch(/guest limit/);
    // The row the reply tried to add is not on the list.
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT);
  });

  it('still records a reply from someone already on the list at the limit', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT);

    const response = await rsvp(
      jsonRequest(`/api/invitations/${invitation.id}/rsvp`, {
        name: 'Guest 2',
        email: 'guest2@plan-test.invalid',
        attending: 'no',
        guestId: invitation.guests[1].id,
        guestToken: await guestToken(invitation.id, invitation.guests[1].id),
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(200);
    const saved = await getInvitation(invitation.id);
    expect(saved?.guests).toHaveLength(NOTE_GUEST_LIMIT);
    expect(saved?.guests.find((row) => row.email === 'guest2@plan-test.invalid')?.status).toBe('no');
  });

  it('lets a Letter invitation take the sixth reply', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, NOTE_GUEST_LIMIT);

    const response = await rsvp(
      jsonRequest(`/api/invitations/${invitation.id}/rsvp`, {
        name: 'Walk-in Guest',
        attending: 'yes',
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(200);
    expect((await getInvitation(invitation.id))?.guests).toHaveLength(NOTE_GUEST_LIMIT + 1);
  });
});

describe('the text allowance', () => {
  /** Gives the first guests a number and consent, the only ones texting may reach. */
  async function makeTextable(invitation: Invitation, count = 2) {
    await mutateInvitation(invitation.id, (current) => {
      current.guests = current.guests.slice(0, count).map((guest) => ({
        ...guest,
        phone: '+15555550123',
        smsConsent: true,
      }));
    });
  }

  const textPath = (id: string) => `/api/invitations/${id}/texts`;
  const reminderPath = (id: string) => `/api/invitations/${id}/reminders`;
  const blast = (id: string) => sendTexts(
    jsonRequest(textPath(id), { body: 'Doors at six', audience: 'all' }),
    { params: Promise.resolve({ id }) },
  );

  function stubTwilio(enabled: boolean) {
    vi.stubEnv('SMS_ENABLED', enabled ? 'true' : 'false');
    vi.stubEnv('TWILIO_ACCOUNT_SID', 'test-account');
    vi.stubEnv('TWILIO_AUTH_TOKEN', 'test-token');
    vi.stubEnv('TWILIO_FROM_NUMBER', '+15005550006');
    const fetchStub = vi.fn().mockImplementation(async () =>
      Response.json({ sid: 'SMfixture', status: 'queued' }),
    );
    vi.stubGlobal('fetch', fetchStub);
    return fetchStub;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('does not call the provider or write history for a paid account while disabled', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 2);
    await makeTextable(invitation);
    vi.mocked(currentUser).mockResolvedValue(user);
    const provider = stubTwilio(false);

    const response = await blast(invitation.id);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ reason: 'sms-disabled' });
    expect(provider).not.toHaveBeenCalled();
    expect((await textUsageThisMonth(user.id)).used).toBe(0);
    expect((await getInvitation(invitation.id))?.texts ?? []).toHaveLength(0);
  });

  it('keeps queued quota after invitation history is capped and the invitation is deleted', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 1);
    await makeTextable(invitation, 1);
    vi.mocked(currentUser).mockResolvedValue(user);
    const provider = stubTwilio(true);

    for (let i = 0; i < 31; i += 1) expect((await blast(invitation.id)).status).toBe(200);

    expect(provider).toHaveBeenCalledTimes(31);
    expect((await getInvitation(invitation.id))?.texts).toHaveLength(30);
    expect((await textUsageThisMonth(user.id)).used).toBe(31);
    await deleteInvitation(invitation.id);
    expect((await textUsageThisMonth(user.id)).used).toBe(31);
  });

  it('charges accepted and ambiguous submissions but not definitive rejections', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 3);
    await makeTextable(invitation, 3);
    vi.mocked(currentUser).mockResolvedValue(user);
    const provider = stubTwilio(true);
    provider.mockResolvedValueOnce(Response.json({ sid: 'SMaccepted' }))
      .mockResolvedValueOnce(new Response(null, { status: 400 }))
      .mockRejectedValueOnce(new Error('lost connection'));

    const response = await blast(invitation.id);

    expect(await response.json()).toMatchObject({ queued: 1, failed: 1, unknown: 1 });
    expect((await textUsageThisMonth(user.id)).used).toBe(2);
    const { rows } = await getPool().query(
      'select outcome, provider, provider_id from sms_dispatch_slots where owner_id = $1 order by slot',
      [user.id],
    );
    expect(rows).toEqual([
      { outcome: 'accepted', provider: 'twilio', provider_id: 'SMaccepted' },
      { outcome: 'rejected', provider: 'twilio', provider_id: null },
      { outcome: 'unknown', provider: 'twilio', provider_id: null },
    ]);
  });

  it('refuses a text blast on a Note invitation and stores nothing', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, 2);
    await makeTextable(invitation);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await sendTexts(
      jsonRequest(textPath(invitation.id), { body: 'Doors at six', audience: 'all' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(403);
    const refusal = (await response.json()) as { error: string; reason: string };
    expect(refusal.reason).toBe('sms');
    expect(refusal.error).toMatch(/Letter plan/);
    // Refused before the provider: no attempt is logged either.
    expect((await getInvitation(invitation.id))?.texts ?? []).toHaveLength(0);
  });

  it('lets only one of two simultaneous sends claim the rest of the month', async () => {
    const user = await makeUser('letter');
    // Room for one 60-text send, not two: the two claims arrive together.
    const [first, second] = await Promise.all([
      reserveTexts(user.id, 60, PLAN_TEXT_ALLOWANCE.letter),
      reserveTexts(user.id, 60, PLAN_TEXT_ALLOWANCE.letter),
    ]);

    const passed = [first, second].filter((claim) => claim.ok);
    expect(passed).toHaveLength(1);
    // The winner's claim counts against the month while it is live.
    expect((await textUsageThisMonth(user.id)).used).toBe(60);

    const id = passed[0].id as string;
    await settleTextSlot(id, 1, { outcome: 'accepted', provider: 'twilio', providerId: 'SMreserved' });
    expect((await textUsageThisMonth(user.id)).used).toBe(60);
    await settleTextSlot(id, 2, { outcome: 'rejected', provider: 'twilio', reason: 'fixture' });
    expect((await textUsageThisMonth(user.id)).used).toBe(59);
    expect((await reserveTexts(user.id, 41, PLAN_TEXT_ALLOWANCE.letter)).ok).toBe(true);
  });

  it('refuses a send that would pass the month’s allowance', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 2);
    await makeTextable(invitation);
    // The ledger already has the entire allowance committed or held.
    expect((await reserveTexts(user.id, PLAN_TEXT_ALLOWANCE.letter, PLAN_TEXT_ALLOWANCE.letter)).ok).toBe(true);
    const provider = stubTwilio(true);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await sendTexts(
      jsonRequest(textPath(invitation.id), { body: 'Doors at six', audience: 'all' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(429);
    const refusal = (await response.json()) as {
      reason: string;
      remaining: number;
      limit: number;
    };
    expect(refusal.reason).toBe('allowance');
    expect(refusal.remaining).toBe(0);
    expect(refusal.limit).toBe(PLAN_TEXT_ALLOWANCE.letter);
    expect(provider).not.toHaveBeenCalled();
    expect((await getInvitation(invitation.id))?.texts ?? []).toHaveLength(0);
  });

  it('does not schedule text reminders for a paid account while SMS is disabled', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 2);
    vi.mocked(currentUser).mockResolvedValue(user);
    const provider = stubTwilio(false);

    const response = await addReminder(
      jsonRequest(reminderPath(invitation.id), {
        sendAt: new Date(Date.now() + 60_000).toISOString(), channel: 'text',
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(503);
    expect((await getInvitation(invitation.id))?.reminders ?? []).toHaveLength(0);
    expect(provider).not.toHaveBeenCalled();
  });

  it('charges a due text reminder to the same ledger as blasts', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 2);
    await makeTextable(invitation);
    vi.mocked(currentUser).mockResolvedValue(user);
    const provider = stubTwilio(true);
    expect((await reserveTexts(user.id, 98, PLAN_TEXT_ALLOWANCE.letter)).ok).toBe(true);

    const response = await addReminder(
      jsonRequest(reminderPath(invitation.id), { sendNow: true, channel: 'text', audience: 'all' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );
    expect(response.status).toBe(200);
    expect((await response.json()).reminders[0]).toMatchObject({ status: 'queued', queued: 2 });
    expect(provider).toHaveBeenCalledTimes(2);
    expect((await blast(invitation.id)).status).toBe(429);
    expect((await textUsageThisMonth(user.id)).used).toBe(100);
  });

  it('does not automatically replay a stale SMS reminder claim', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 2);
    await makeTextable(invitation);
    vi.mocked(currentUser).mockResolvedValue(user);
    const provider = stubTwilio(true);
    const old = new Date(Date.now() - 4 * 60 * 60_000).toISOString();
    await mutateInvitation(invitation.id, (current) => {
      current.reminders = [{
        id: 'stale_text', channel: 'text', audience: 'all', status: 'scheduled',
        createdAt: old, sendAt: old, claimedAt: old, sendingId: 'abandoned-claim',
      }];
    });

    await sendDueReminders(new Request(`http://localhost${reminderPath(invitation.id)}`, { method: 'PUT' }),
      { params: Promise.resolve({ id: invitation.id }) });

    expect((await getInvitation(invitation.id))?.reminders?.[0]).toMatchObject({ status: 'unknown' });
    expect(provider).not.toHaveBeenCalled();
  });

  it('refuses to schedule a text reminder on Note', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, 2);
    await makeTextable(invitation);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await addReminder(
      jsonRequest(reminderPath(invitation.id), {
        sendAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        audience: 'pending',
        channel: 'text',
      }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(403);
    const refusal = (await response.json()) as { reason: string };
    expect(refusal.reason).toBe('sms');
    expect((await getInvitation(invitation.id))?.reminders ?? []).toHaveLength(0);
  });

  it('does not send a text reminder left over on a Note invitation', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, 2);
    await makeTextable(invitation);
    // Scheduled while the account was on Letter, due after it fell to Note.
    await mutateInvitation(invitation.id, (current) => {
      current.reminders = [
        {
          id: 'reminder_text',
          sendAt: new Date(Date.now() - 60 * 1000).toISOString(),
          audience: 'pending',
          channel: 'text',
          createdAt: new Date(Date.now() - 120 * 1000).toISOString(),
          status: 'scheduled',
        },
      ];
    });
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await sendDueReminders(
      new Request(`http://localhost${reminderPath(invitation.id)}`, { method: 'PUT' }),
      { params: Promise.resolve({ id: invitation.id }) },
    );

    expect(response.status).toBe(200);
    const stored = (await getInvitation(invitation.id))?.reminders?.[0];
    expect(stored?.status).toBe('failed');
    expect(stored?.delivered ?? 0).toBe(0);
    expect(stored?.detail).toMatch(/Letter plan/);
  });
});

describe('the seating plan gate', () => {
  const table = {
    id: 'table_1',
    name: 'Top table',
    shape: 'round',
    seats: 4,
    x: 20,
    y: 20,
    chairs: [null, null, null, null],
  };
  const path = (id: string) => `/api/invitations/${id}/seating`;
  const body = () => ({ tables: [table], items: [], finalized: true });

  it('refuses a Note invitation and stores nothing', async () => {
    const user = await makeUser('note');
    const invitation = await seedOwned(user, 2);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await putSeating(putRequest(path(invitation.id), body()), {
      params: Promise.resolve({ id: invitation.id }),
    });

    expect(response.status).toBe(403);
    const refusal = (await response.json()) as { error: string; reason: string };
    expect(refusal.reason).toBe('seating');
    expect(refusal.error).toMatch(/Note plan does not include the seating plan/);
    // A new invitation starts with an empty plan; the refused save leaves it so.
    const stored = await getInvitation(invitation.id);
    expect(stored?.seating?.tables).toEqual([]);
    expect(stored?.seating?.finalized).not.toBe(true);
  });

  it('saves the plan on a Letter invitation', async () => {
    const user = await makeUser('letter');
    const invitation = await seedOwned(user, 2);
    vi.mocked(currentUser).mockResolvedValue(user);

    const response = await putSeating(putRequest(path(invitation.id), body()), {
      params: Promise.resolve({ id: invitation.id }),
    });

    expect(response.status).toBe(200);
    const saved = await getInvitation(invitation.id);
    expect(saved?.seating?.finalized).toBe(true);
    expect(saved?.seating?.tables[0]?.name).toBe('Top table');
  });
});

describe('workspace guest management', () => {
  it('edits, removes, and restores the saved row with the same personal link', async () => {
    const owner = await makeUser('note');
    const cohost = await makeUser('note');
    const invitation = await seedOwned(owner, 1);
    await grantCoHost(invitation.id, owner, cohost);
    const { id } = invitation;
    const ctx = { params: Promise.resolve({ id }) };
    const path = `/api/invitations/${id}/guests`;
    const guestId = invitation.guests[0].id;
    const patch = () => new Request(`http://localhost${path}`, {
      method: 'PATCH', body: JSON.stringify({ guestId, patch: { name: 'Edited guest', household: 'Edited household' } }),
    });
    vi.mocked(currentUser).mockResolvedValue(null);
    expect((await editGuest(patch(), ctx)).status).toBe(404);
    vi.mocked(currentUser).mockResolvedValue(cohost);
    expect((await editGuest(patch(), ctx)).status).toBe(200);
    const removed = await removeGuest(new Request(`http://localhost${path}?guestId=${guestId}`), ctx);
    expect(removed.status).toBe(200);
    const result = await removed.json();
    expect(result.removed).toMatchObject({ id: guestId, name: 'Edited guest', household: 'Edited household' });
    expect((await getInvitation(id))?.guests).toEqual([]);
    const restored = await addGuest(jsonRequest(path, { restore: result.removed }), ctx);
    expect(restored.status).toBe(200);
    expect((await getInvitation(id))?.guests[0]).toMatchObject({
      id: guestId, name: 'Edited guest', household: 'Edited household',
    });
  });

  it('refuses host status changes and undo that would exceed event capacity', async () => {
    const owner = await makeUser('note');
    const { id } = await seedOwned(owner, 2);
    vi.mocked(currentUser).mockResolvedValue(owner);
    await mutateInvitation(id, (current) => {
      current.settings.capacity = 1;
      current.guests[0].status = 'yes';
    });
    const ctx = { params: Promise.resolve({ id }) };
    const path = `/api/invitations/${id}/guests`;
    const patch = new Request(`http://localhost${path}`, {
      method: 'PATCH', body: JSON.stringify({ guestId: 'guest_2', patch: { status: 'yes' } }),
    });
    expect((await editGuest(patch, ctx)).status).toBe(409);
    const removed = await removeGuest(new Request(`http://localhost${path}?guestId=guest_1`), ctx);
    const { removed: row } = await removed.json();
    await mutateInvitation(id, (current) => { current.guests[0].status = 'yes'; });
    expect((await addGuest(jsonRequest(path, { restore: row }), ctx)).status).toBe(409);
    expect((await getInvitation(id))?.guests.map(({ id, status }) => [id, status])).toEqual([['guest_2', 'yes']]);
  });

  it('refuses undo after someone fills the plan slot freed by removal', async () => {
    const owner = await makeUser('note');
    const { id, guests } = await seedOwned(owner, NOTE_GUEST_LIMIT);
    vi.mocked(currentUser).mockResolvedValue(owner);
    const ctx = { params: Promise.resolve({ id }) };
    const path = `/api/invitations/${id}/guests`;
    const [first] = guests;
    expect((await removeGuest(new Request(`http://localhost${path}?guestId=${first.id}`), ctx)).status).toBe(200);
    expect((await addGuest(jsonRequest(path, { name: 'New guest' }), ctx)).status).toBe(200);
    expect((await addGuest(jsonRequest(path, { restore: first }), ctx)).status).toBe(403);
    expect((await getInvitation(id))?.guests).toHaveLength(NOTE_GUEST_LIMIT);
  });
});
