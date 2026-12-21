import type { PoolClient, QueryResultRow } from 'pg';
import requiredMigrations from '../app/api/health/required-migrations.json';
import { polarConfig } from './billing';
import { bayadGateConfig } from './bayadgate';
import { getPool } from './db';
import { emailSetup } from './email';
import { smsSetup } from './sms';

export type AdminOverview = {
  counts: { accounts: number; invitations: number; rsvps: number };
  billing: { unresolved: number; creationUncertain: number };
  health: {
    schema: 'current' | 'pending' | 'unknown'; database: 'up' | 'down';
    emailConfigured: boolean; polarConfigured: boolean; bayadGateConfigured: boolean; smsConfigured: boolean;
  };
  /** False means counts are placeholders, not measurements. */
  totalsAvailable?: boolean;
};

export type AdminLookupResult = { status: 'invalid' | 'not-found' } | {
  status: 'found';
  account: { id: string; name: string; email: string; plan: string; invitationCount: number };
  events: { id: string; title: string; rsvpCount: number; coHostCount: number }[];
  eventPage?: number;
  eventPageSize?: number;
  receipts: { plan: string; amount: number; currency: string; provider: string; reference: string; createdAt: string }[];
  checkout: null | { plan: string; reference: string | null; createdAt: string };
};

type Found = Extract<AdminLookupResult, { status: 'found' }>;
const DETAIL_LIMIT = 25;

// A reply is the main guest's yes/no/maybe, not an invite or a generated companion row.
const rsvpCount = `(select count(*)::float8 from jsonb_array_elements(
  case when jsonb_typeof(i.document->'guests') = 'array' then i.document->'guests' else '[]'::jsonb end
) as guest where guest->>'status' in ('yes', 'no', 'maybe') and nullif(guest->>'companionOf', '') is null)`;

const coHostCount = `(select count(*)::float8 from jsonb_array_elements(
  case when jsonb_typeof(i.co_host_grants) = 'array' then i.co_host_grants else '[]'::jsonb end
) as grant_row where jsonb_typeof(grant_row->'accountId') = 'string' and grant_row->>'accountId' <> '')`;

type Query = <Row extends QueryResultRow>(sql: string, params?: unknown[]) => Promise<Row[]>;

/** Bound acquisition and the entire transaction, not just each individual SQL statement. */
async function inAdminTransaction<T>(readOnly: boolean, work: (query: Query) => Promise<T>): Promise<T> {
  let client: PoolClient | undefined;
  let committed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Admin database deadline exceeded.')), 4_000);
    timer.unref?.();
  });
  try {
    const pending = getPool().connect();
    try {
      client = await Promise.race([pending, deadline]);
    } catch (error) {
      void pending.then((late) => late.release()).catch(() => undefined);
      throw error;
    }
    const db = client;
    const query: Query = async (sql, params) => (await Promise.race([db.query(sql, params), deadline])).rows;
    await query(readOnly ? 'begin isolation level repeatable read read only' : 'begin isolation level repeatable read');
    await query("set local statement_timeout = '3s'");
    const result = await work(query);
    await query('commit');
    committed = true;
    return result;
  } finally {
    clearTimeout(timer);
    // On failure discard the socket, which also aborts any uncommitted audit.
    if (committed) client?.release();
    else client?.release(true);
  }
}

/** Callers must authorize the actor before calling this function. */
export async function lookupAdminAccount(actorId: string, query: string): Promise<AdminLookupResult> {
  if (query.length > 254 || [...query].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    return { status: 'invalid' };
  }
  const value = query.trim();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  if (!email && !/^inv_[A-Za-z0-9_-]{1,124}$/.test(value)) return { status: 'invalid' };
  return readAdminAccount(actorId, email ? 'email' : 'event', email ? value.toLowerCase() : value, 1);
}

/** Caller must reauthorize the operator on every page request. */
export async function getAdminAccountDetails(actorId: string, accountId: string, page: number): Promise<AdminLookupResult> {
  if (typeof accountId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(accountId) ||
      !Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / DETAIL_LIMIT)) {
    return { status: 'invalid' };
  }
  return readAdminAccount(actorId, 'account', accountId, page);
}

async function readAdminAccount(
  actorId: string, by: 'email' | 'event' | 'account', value: string, page: number,
): Promise<AdminLookupResult> {
  const match = by === 'account' ? 'u.id = $1' : by === 'email' ? 'u.email = $1'
    : 'u.id = (select owner_id from invitations where id = $1)';
  const order = by === 'account' ? 'id desc' : 'requested desc, updated_at desc, id desc';
  try {
    return await inAdminTransaction(false, async (sql) => {
      const [result] = await sql<{
        account: Found['account'] | null;
        events: Found['events']; receipts: Found['receipts']; checkout: Found['checkout'];
      }>(`
        with matched as materialized (
          select u.id, u.name, u.email, u.plan,
            (select count(*)::float8 from invitations i where i.owner_id = u.id) as "invitationCount"
          from users u where ${match}
        ), audit as (
          insert into admin_lookup_audit (actor_id, account_id) values ($2, (select id from matched)) returning id
        ), recent_events as materialized (
          select id, title, document, co_host_grants, updated_at, coalesce(id = $4::text, false) as requested
          from invitations where owner_id = (select id from matched)
          order by ${order} limit $3
          offset least($5::bigint, (select greatest("invitationCount"::bigint - 1, 0) / $3::bigint * $3::bigint from matched))
        )
        select (select to_jsonb(matched) from matched) as account,
          coalesce((select jsonb_agg(jsonb_build_object(
            'id', i.id, 'title', i.title, 'rsvpCount', ${rsvpCount}, 'coHostCount', ${coHostCount}
          ) order by ${order}) from recent_events i), '[]'::jsonb) as events,
          coalesce((select jsonb_agg(to_jsonb(p) order by p."createdAt" desc, p.reference desc) from (
            select plan, amount, currency, provider, external_id as reference, created_at as "createdAt"
            from purchases where user_id = (select id from matched)
            order by created_at desc, external_id desc limit $3
          ) p), '[]'::jsonb) as receipts,
          (select to_jsonb(c) from (
            select plan, checkout_id as reference, created_at as "createdAt"
            from checkout_intents where user_id = (select id from matched)
          ) c) as checkout
        from audit`, [value, actorId, DETAIL_LIMIT, by === 'event' ? value : null, (page - 1) * DETAIL_LIMIT]);
      if (!result) throw new Error('Lookup was not audited.');
      const { account, events, receipts, checkout } = result;
      if (!account) return { status: 'not-found' };
      return { status: 'found', account, events,
        ...(by === 'account' && {
          eventPage: Math.min(page, Math.max(1, Math.ceil(account.invitationCount / DETAIL_LIMIT))),
          eventPageSize: DETAIL_LIMIT,
        }),
        receipts: receipts.map((row) => ({ ...row, createdAt: new Date(row.createdAt).toISOString() })),
        checkout: checkout && { ...checkout, createdAt: new Date(checkout.createdAt).toISOString() },
      };
    });
  } catch {
    // Database errors may include bound values or infrastructure details.
    throw new Error('Admin account lookup is unavailable.');
  }
}

/** Call only after admin authorization. Audit exactly the accounts returned by this page. */
export async function listAdminAccounts(actorId: string, page: number) {
  const pageSize = 25;
  try {
    return await inAdminTransaction(false, async (sql) => {
      const [{ total }] = await sql<{ total: number }>('select count(*)::float8 as total from users');
      const lastPage = Math.max(1, Math.ceil(total / pageSize));
      const current = Number.isSafeInteger(page) ? Math.max(1, Math.min(page, lastPage)) : 1;
      const offset = (current - 1) * pageSize;
      const rows = await sql<{
        id: string; name: string; email: string; plan: string; verified: boolean; joined: Date; invitationCount: number;
      }>(`
        with visible as materialized (
          select id, name, email, plan, email_verified_at is not null as verified, created_at
          from users order by created_at desc, id desc limit $1 offset $2
        ), audited as (
          insert into admin_lookup_audit (actor_id, account_id)
          select $3, id from visible returning account_id
        )
        select u.id, u.name, u.email, u.plan, u.verified, u.created_at as joined,
          (select count(*)::float8 from invitations i where i.owner_id = u.id) as "invitationCount"
        from visible u join audited a on a.account_id = u.id
        order by u.created_at desc, u.id desc`, [pageSize, offset, actorId]);
      if (rows.length !== Math.min(pageSize, total - offset)) throw new Error('Incomplete account audit.');
      return {
        accounts: rows.map((row) => ({ ...row, joined: new Date(row.joined).toISOString() })),
        total, page: current, pageSize,
      };
    });
  } catch {
    throw new Error('Admin account list is unavailable.');
  }
}

/** Read runtime configuration only; no provider access or deliverability checks. */
export async function getAdminOverview(): Promise<AdminOverview> {
  const health: AdminOverview['health'] = {
    database: 'down', schema: 'unknown', emailConfigured: Boolean(emailSetup().provider),
    polarConfigured: polarConfig() !== null, bayadGateConfigured: bayadGateConfig() !== null,
    smsConfigured: Boolean(smsSetup().provider),
  };
  const unavailable: AdminOverview = {
    counts: { accounts: 0, invitations: 0, rsvps: 0 },
    billing: { unresolved: 0, creationUncertain: 0 },
    health, totalsAvailable: false,
  };

  try {
    return await inAdminTransaction(true, async (sql) => {
      const [probe] = await sql<{ ledger: boolean }>(`select to_regclass('schema_migrations') is not null as ledger`);
      health.database = 'up';
      const versions = probe.ledger ? await sql<{ version: string }>(
        'select version from schema_migrations where version = any($1::text[])', [requiredMigrations],
      ) : [];
      const applied = new Set(versions.map(({ version }) => version));
      health.schema = requiredMigrations.every((name) => applied.has(name)) ? 'current' : 'pending';
      if (health.schema !== 'current') return unavailable;

      const [totals] = await sql<AdminOverview['counts'] & AdminOverview['billing']>(`
        select (select count(*)::float8 from users) as accounts,
          i.invitations, i.rsvps, c.unresolved, c."creationUncertain"
        from (select count(*)::float8 as invitations, coalesce(sum(${rsvpCount}), 0) as rsvps from invitations i) i
        cross join (select count(*)::float8 as unresolved,
          (count(*) filter (where checkout_id is null))::float8 as "creationUncertain" from checkout_intents) c`);
      const { accounts, invitations, rsvps, unresolved, creationUncertain } = totals;
      return { counts: { accounts, invitations, rsvps }, billing: { unresolved, creationUncertain }, health, totalsAvailable: true };
    });
  } catch {
    return unavailable;
  }
}
