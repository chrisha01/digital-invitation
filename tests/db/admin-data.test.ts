import { afterAll, beforeEach, expect, it } from 'vitest';
import { getAdminOverview, lookupAdminAccount } from '@/lib/admin-data';
import { getPool } from '@/lib/db';

const database = new URL(process.env.DATABASE_URL ?? 'postgres://invalid/none');
if (database.protocol !== 'postgresql:' || database.hostname !== '127.0.0.1' ||
    !/^\/[a-z0-9_]+_test$/.test(database.pathname) || database.search) {
  throw new Error('Admin data tests require a disposable loopback Postgres _test database.');
}

beforeEach(async () => {
  await getPool().query('truncate admin_lookup_audit, invitations, users cascade');
  await getPool().query(`insert into users (id, name, email, salt, hash, created_at, password_changed_at) values
    ('actor', 'Staff', 'staff@example.test', 's', 'h', now(), now()),
    ('owner', 'Owner', 'owner@example.test', 's', 'h', now(), now())`);
});

afterAll(() => getPool().end());

it('looks up an exact normalized email and records the matched account without search text', async () => {
  expect(await lookupAdminAccount('actor', ' Owner@Example.Test ')).toEqual({
    status: 'found', account: { id: 'owner', name: 'Owner', email: 'owner@example.test', plan: 'note', invitationCount: 0 },
    events: [], receipts: [], checkout: null,
  });
  const { rows } = await getPool().query('select * from admin_lookup_audit');
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ actor_id: 'actor', account_id: 'owner', created_at: expect.any(Date) });
  expect(Object.keys(rows[0]).sort()).toEqual(['account_id', 'actor_id', 'created_at', 'id']);
});

const createdAt = '2026-01-01T00:00:00.000Z';

it('looks up the invitation owner and returns only event and recorded-payment summaries', async () => {
  await getPool().query(`insert into invitations (id, owner_id, title, created_at, updated_at, document, co_host_grants, collaborators)
    values ('inv_Exact', 'owner', 'Wedding', now(), now(), $1, $2, array['legacy@example.test']),
           ('inv_Other', 'actor', 'Other event', now(), now(), '{}', '[]', '{}')`, [
    JSON.stringify({ internalLink: 'private-link', guests: [
      { status: 'yes', name: 'private guest', phone: 'private phone' },
      { status: 'no', name: 'secret decline' }, { status: 'maybe' }, { status: 'invited' },
      { status: 'yes', companionOf: 'main guest' },
    ] }),
    JSON.stringify([{ accountId: 'actor', email: 'accepted@example.test', nonce: 'private-nonce' },
      { email: 'pending@example.test', nonce: 'private-pending-nonce' }]),
  ]);
  await getPool().query(`insert into purchases (id, user_id, plan, amount, currency, provider, external_id, created_at)
    values ('owner-paid', 'owner', 'letter', 1200, 'usd', 'stripe', 'cs_old', $1),
           ('actor-paid', 'actor', 'suite', 9999, 'usd', 'polar', 'private-receipt', $1)`, [createdAt]);
  await getPool().query(`insert into checkout_intents (id, user_id, plan, environment, organization_id, product_id, created_at)
    values ('00000000-0000-4000-8000-000000000001', 'owner', 'suite', 'sandbox',
      '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', $1)`, [createdAt]);

  expect(await lookupAdminAccount('actor', 'inv_Exact')).toEqual({
    status: 'found', account: { id: 'owner', name: 'Owner', email: 'owner@example.test', plan: 'note', invitationCount: 1 },
    events: [{ id: 'inv_Exact', title: 'Wedding', rsvpCount: 3, coHostCount: 1 }],
    receipts: [{ plan: 'letter', amount: 1200, currency: 'usd', provider: 'stripe', reference: 'cs_old', createdAt }],
    checkout: { plan: 'suite', reference: null, createdAt },
  });
  await getPool().query(`update checkout_intents set checkout_id = '00000000-0000-4000-8000-000000000004' where user_id = 'owner'`);
  expect(await lookupAdminAccount('actor', 'inv_Exact')).toMatchObject({
    checkout: { plan: 'suite', reference: '00000000-0000-4000-8000-000000000004', createdAt },
  });
});

it('audits exact misses without recording lookup text and rejects partial terms and URLs', async () => {
  expect(await lookupAdminAccount('actor', 'owner')).toEqual({ status: 'invalid' });
  expect(await lookupAdminAccount('actor', ' https://example.test/inv_Exact ')).toEqual({ status: 'invalid' });
  expect(await lookupAdminAccount('actor', `${'a'.repeat(255)}@example.test`)).toEqual({ status: 'invalid' });
  expect(await lookupAdminAccount('actor', 'inv_Unknown')).toEqual({ status: 'not-found' });
  expect(await lookupAdminAccount('actor', 'missing@example.test')).toEqual({ status: 'not-found' });
  expect(await lookupAdminAccount('actor', '%@example.test')).toEqual({ status: 'not-found' });
  const { rows } = await getPool().query('select actor_id, account_id from admin_lookup_audit order by id');
  expect(rows).toEqual(Array.from({ length: 3 }, () => ({ actor_id: 'actor', account_id: null })));
});

it('retains audit IDs after account removal and fails closed if the audit insert fails', async () => {
  await expect(lookupAdminAccount('', 'owner@example.test')).rejects.toThrow(/^Admin account lookup is unavailable\.$/);
  expect((await getPool().query('select id from admin_lookup_audit')).rows).toEqual([]);
  await lookupAdminAccount('actor', 'owner@example.test');
  await getPool().query(`delete from users where id in ('actor', 'owner')`);
  expect((await getPool().query('select actor_id, account_id from admin_lookup_audit')).rows)
    .toEqual([{ actor_id: 'actor', account_id: 'owner' }]);
});

it('bounds recent invitation and receipt results without truncating the invitation count', async () => {
  await getPool().query(`insert into invitations (id, owner_id, title, created_at, updated_at, document)
    select 'inv_' || n, 'owner', 'Event', now(), now() + n * interval '1 second', '{}'::jsonb
    from generate_series(1, 40) n`);
  await getPool().query(`insert into purchases (id, user_id, plan, amount, external_id, created_at)
    select 'purchase_' || n, 'owner', 'letter', 1200, 'reference_' || n, now() + n * interval '1 second'
    from generate_series(1, 40) n`);
  expect(await lookupAdminAccount('actor', 'owner@example.test')).toMatchObject({
    account: { invitationCount: 40 },
    events: Array.from({ length: 25 }, (_, i) => ({ id: `inv_${40 - i}`, rsvpCount: 0, coHostCount: 0 })),
    receipts: Array.from({ length: 25 }, (_, i) => ({ reference: `reference_${40 - i}` })),
  });
  expect(await lookupAdminAccount('actor', 'inv_1')).toMatchObject({
    account: { invitationCount: 40 },
    events: [{ id: 'inv_1' }, ...Array.from({ length: 24 }, (_, i) => ({ id: `inv_${40 - i}` }))],
  });
});

it('reports exact overview counts and only recorded unresolved checkout state', async () => {
  await getPool().query(`insert into invitations (id, owner_id, created_at, updated_at, document) values
    ('inv_overview', 'owner', now(), now(), '{"guests":[{"status":"yes"},{"status":"no"},{"status":"invited"}]}'),
    ('inv_malformed', null, now(), now(), '{"guests":{}}')`);
  await getPool().query(`insert into checkout_intents (id, user_id, plan, environment, organization_id, product_id, checkout_id)
    values ('00000000-0000-4000-8000-000000000001', 'owner', 'suite', 'sandbox',
      '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000003', null),
    ('00000000-0000-4000-8000-000000000004', 'actor', 'letter', 'sandbox',
      '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000006')`);
  expect(await getAdminOverview()).toMatchObject({
    counts: { accounts: 2, invitations: 2, rsvps: 2 },
    billing: { unresolved: 2, creationUncertain: 1 },
    health: { database: 'up', schema: 'current' }, totalsAvailable: true,
  });
});

it('reports a missing readiness entry as pending without displaying zero activity as measured', async () => {
  const migration = '0001_invitations.sql';
  await getPool().query('delete from schema_migrations where version = $1', [migration]);
  try {
    expect(await getAdminOverview()).toMatchObject({
      health: { database: 'up', schema: 'pending' }, totalsAvailable: false,
    });
  } finally {
    await getPool().query('insert into schema_migrations (version) values ($1) on conflict do nothing', [migration]);
  }
});
