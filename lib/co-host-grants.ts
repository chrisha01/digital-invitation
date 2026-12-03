import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { SessionUser } from './auth';
import { getPool } from './db';

export type CoHostGrant = { email: string; nonce: string; accountId?: string };
type GrantRow = { owner_id: string | null; co_host_grants: CoHostGrant[] | null };

export function coHostRoster(grants: CoHostGrant[]) {
  return {
    collaborators: grants.map(({ email }) => email),
    pendingCollaborators: grants.filter(({ accountId }) => !accountId).map(({ email }) => email),
  };
}
const MAX_COLLABORATORS = 10;

/** Use the same invitation row lock as document edits. No generic document
 * write can change the grant column, and competing changes cannot interleave. */
async function changeGrants<T>(
  id: string,
  change: (row: GrantRow, client: PoolClient) => { grants: CoHostGrant[]; result: T } | null
    | Promise<{ grants: CoHostGrant[]; result: T } | null>,
): Promise<T | null> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const { rows } = await client.query<GrantRow>(
      'select owner_id, co_host_grants from invitations where id = $1 for update', [id],
    );
    if (rows[0] && rows[0].co_host_grants === null) {
      rows[0].co_host_grants = [];
    }
    const next = rows[0] ? await change(rows[0], client) : null;
    if (!next) {
      await client.query('rollback');
      return null;
    }
    await client.query('update invitations set co_host_grants = $2 where id = $1', [
      id, JSON.stringify(next.grants),
    ]);
    await client.query('commit');
    return next.result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

type AddResult = { grant: CoHostGrant } | { error: 'duplicate' | 'limit' };

export function addCoHostGrant(id: string, ownerId: string, email: string) {
  return changeGrants<AddResult>(id, ({ owner_id, co_host_grants: rawGrants }) => {
    if (owner_id !== ownerId) return null;
    const grants = rawGrants ?? [];
    if (grants.some((grant) => grant.email === email)) return { grants, result: { error: 'duplicate' } };
    if (grants.length >= MAX_COLLABORATORS) return { grants, result: { error: 'limit' } };
    const grant = { email, nonce: randomUUID() };
    return { grants: [...grants, grant], result: { grant } };
  });
}

export function removeCoHostGrant(id: string, ownerId: string, email: string) {
  return changeGrants<ReturnType<typeof coHostRoster>>(id, ({ owner_id, co_host_grants: rawGrants }) => {
    if (owner_id !== ownerId) return null;
    const grants = rawGrants ?? [];
    const remaining = grants.filter((grant) => grant.email !== email);
    return { grants: remaining, result: coHostRoster(remaining) };
  });
}

export async function pendingCoHostNonce(id: string, ownerId: string, email: string) {
  const { rows } = await getPool().query<GrantRow>(
    'select co_host_grants from invitations where id = $1 and owner_id = $2', [id, ownerId],
  );
  const grants = rows[0]?.co_host_grants ?? [];
  return grants.find((grant) => grant.email === email && !grant.accountId)?.nonce ?? null;
}

export async function acceptCoHostGrant(id: string, user: SessionUser, nonce: string, expiresAt: number) {
  return (await changeGrants(id, async ({ owner_id, co_host_grants: rawGrants }, client) => {
    if (!owner_id || owner_id === user.id || expiresAt <= Date.now()) return null;
    const grants = rawGrants ?? [];
    const email = user.email.toLowerCase();
    const pending = grants.find((grant) => grant.nonce === nonce && grant.email === email && !grant.accountId);
    if (!pending) return null;
    // Acceptance is sensitive: check the live account rather than depending on
    // the short session cache, and hold it stable until the grant commits.
    const account = await client.query(
      `select 1 from users where id = $1 and email = $2
        and date_trunc('milliseconds', password_changed_at) = $3::timestamptz for share`,
      [user.id, pending.email, user.sessionVersion],
    );
    if (!account.rowCount || expiresAt <= Date.now()) return null;
    return {
      grants: grants.map((grant) => grant === pending ? { ...grant, accountId: user.id } : grant),
      result: true,
    };
  })) === true;
}
