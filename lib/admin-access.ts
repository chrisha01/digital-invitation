import 'server-only';

import { createHash, createHmac, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { readSession, SESSION_COOKIE, type SessionUser } from './auth';
import { authEmailOrigin } from './auth-origin';
import { isAdminTotpCode, matchingTotpStep, parseAdminTotpSecrets, TOTP_STEP_SECONDS } from './admin-totp';
import { getPool } from './db';

export const ADMIN_COOKIE = 'gatherly_admin';
const GRANT_SECONDS = 15 * 60;
const ATTEMPT_SECONDS = 5 * 60;
const MAX_FAILURES = 5;

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    path: '/',
    maxAge: GRANT_SECONDS,
    secure: process.env.NODE_ENV === 'production',
  };
}

export type AdminAccess = { status: 'disabled' | 'signed-out' | 'forbidden' | 'mfa-required' } |
  { status: 'authorized'; user: SessionUser };

type Operator = { status: 'eligible'; user: SessionUser; session: string; secret: Buffer; token?: string } |
  { status: 'disabled' | 'signed-out' | 'forbidden' };

type OperatorCookies = Pick<Awaited<ReturnType<typeof cookies>>, 'get'>;

async function currentOperator(
  onStage?: (stage: AdminUnlockStage) => void,
  requestCookies?: OperatorCookies,
): Promise<Operator> {
  const operators = parseAdminTotpSecrets(process.env.ADMIN_TOTP_SECRETS);
  if (!operators || !authEmailOrigin()) return { status: 'disabled' };
  onStage?.('operator-cookies');
  const jar = requestCookies ?? await cookies();
  const session = jar.get(SESSION_COOKIE)?.value;
  if (!session) return { status: 'signed-out' };
  onStage?.('operator-session');
  const user = await readSession(session, { fresh: true });
  if (!user) return { status: 'signed-out' };
  const secret = operators.get(user.id);
  if (!secret) return { status: 'forbidden' };
  onStage?.('operator-cookies');
  return { status: 'eligible', user, session, secret, token: jar.get(ADMIN_COOKIE)?.value };
}

function validGrantToken(token: string | undefined): token is string {
  return typeof token === 'string' && token.length === 43 && /^[A-Za-z0-9_-]+$/.test(token);
}

function grantDigest(session: string, token: string): Buffer {
  // The opaque browser value is useless with a different signed session, even
  // for the same operator. The ordinary session format does not contain a colon.
  return createHash('sha256').update(`gatherly-admin-v1:${token}:${session}`).digest();
}

function secretTag(secret: Buffer, digest: Buffer): Buffer {
  return createHmac('sha256', secret).update('gatherly-admin-secret-v1:').update(digest).digest();
}

export async function adminAccess(): Promise<AdminAccess> {
  try {
    const operator = await currentOperator();
    if (operator.status !== 'eligible') return { status: operator.status };
    const { user, session, secret, token } = operator;
    if (!validGrantToken(token)) return { status: 'mfa-required' };
    const digest = grantDigest(session, token);
    const valid = await getPool().query(
      `select 1 from admin_access_state s join users u on u.id = s.user_id
       where s.user_id = $1 and date_trunc('milliseconds', u.password_changed_at) = $2::timestamptz
         and s.grant_digest = $3 and s.grant_secret_tag = $4 and s.grant_expires_at > clock_timestamp()`,
      [user.id, user.sessionVersion, digest, secretTag(secret, digest)],
    );
    return valid.rowCount ? { status: 'authorized', user } : { status: 'mfa-required' };
  } catch {
    // Fail closed without exposing database details or cookie material.
    return { status: 'disabled' };
  }
}

type UnlockResult = { status: 'disabled' | 'signed-out' | 'forbidden' | 'invalid' | 'rejected' } |
  { status: 'locked'; retryAfter: number } | { status: 'unlocked'; token: string };

export type AdminUnlockStage = 'operator-check' | 'operator-cookies' | 'operator-session' | 'db-connect' | 'transaction-begin' |
  'account-lock' | 'state-init' | 'state-lock' | 'db-clock' | 'code-check' |
  'attempt-write' | 'grant-write' | 'transaction-commit' | 'transaction-rollback' | 'response';

export async function unlockAdmin(
  code: string,
  onStage?: (stage: AdminUnlockStage) => void,
  requestCookies?: OperatorCookies,
): Promise<UnlockResult> {
  if (!isAdminTotpCode(code)) return { status: 'invalid' };
  onStage?.('operator-check');
  const operator = await currentOperator(onStage, requestCookies);
  if (operator.status !== 'eligible') return { status: operator.status };
  const { user, session, secret } = operator;
  onStage?.('db-connect');
  const client = await getPool().connect();
  let discard = false;
  try {
    onStage?.('transaction-begin');
    await client.query('begin');
    // Hold the account version stable until the grant is committed. A concurrent
    // password reset either retires the session first, or invalidates this grant.
    onStage?.('account-lock');
    const current = await client.query(
      `select 1 from users where id = $1 and date_trunc('milliseconds', password_changed_at) = $2::timestamptz for share`,
      [user.id, user.sessionVersion],
    );
    if (!current.rowCount) {
      onStage?.('transaction-rollback');
      await client.query('rollback');
      return { status: 'signed-out' };
    }
    onStage?.('state-init');
    await client.query('insert into admin_access_state (user_id) values ($1) on conflict do nothing', [user.id]);
    onStage?.('state-lock');
    const { rows: [state] } = await client.query<{
      attempt_window_at: Date | null; failed_attempts: number; last_totp_step: string | null;
    }>(`select attempt_window_at, failed_attempts, last_totp_step from admin_access_state where user_id = $1 for update`, [user.id]);
    onStage?.('db-clock');
    const { rows: [{ now }] } = await client.query<{ now: Date }>('select clock_timestamp() as now');
    onStage?.('code-check');
    const remaining = Math.ceil(((state.attempt_window_at?.getTime() ?? 0) - now.getTime()) / 1000 + ATTEMPT_SECONDS);
    const failures = remaining > 0 ? state.failed_attempts : 0;
    if (failures >= MAX_FAILURES) {
      onStage?.('transaction-commit');
      await client.query('commit');
      return { status: 'locked', retryAfter: remaining };
    }

    const step = matchingTotpStep(secret, code, Math.floor(now.getTime() / (1000 * TOTP_STEP_SECONDS)));
    if (step === null || (state.last_totp_step !== null && step <= Number(state.last_totp_step))) {
      onStage?.('attempt-write');
      await client.query(
        'update admin_access_state set attempt_window_at = $2, failed_attempts = $3 where user_id = $1',
        [user.id, remaining > 0 ? state.attempt_window_at : now, failures + 1],
      );
      onStage?.('transaction-commit');
      await client.query('commit');
      return { status: 'rejected' };
    }

    onStage?.('grant-write');
    const token = randomBytes(32).toString('base64url');
    const digest = grantDigest(session, token);
    await client.query(
      `update admin_access_state set last_totp_step = $2, grant_digest = $3, grant_secret_tag = $4,
        grant_expires_at = $5, attempt_window_at = null, failed_attempts = 0 where user_id = $1`,
      [user.id, step, digest, secretTag(secret, digest), new Date(now.getTime() + GRANT_SECONDS * 1000)],
    );
    onStage?.('transaction-commit');
    await client.query('commit');
    return { status: 'unlocked', token };
  } catch (error) {
    try { await client.query('rollback'); } catch { discard = true; }
    throw error;
  } finally {
    client.release(discard);
  }
}

export async function revokeCurrentAdminGrant(): Promise<void> {
  const jar = await cookies();
  const session = jar.get(SESSION_COOKIE)?.value;
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (!session || session.length > 4096 || !validGrantToken(token)) return;
  // A revocation matches the exact cookie pair; it does not reset throttling
  // or replay state and cannot remove another session's grant.
  await getPool().query(
    `update admin_access_state set grant_digest = null, grant_secret_tag = null, grant_expires_at = null where grant_digest = $1`,
    [grantDigest(session, token)],
  );
}
