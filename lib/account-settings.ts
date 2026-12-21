import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { PoolClient } from 'pg';
import { SESSION_COOKIE, forgetUser, issueSession, readSession, sessionCookieOptions, validatePassword } from './auth';
import { appOrigin } from './app-origin';
import { getPool } from './db';
import { emailSetup, sendEmail } from './email';
import { discardImages, imageUrls } from './images';
import type { GuestDiscussion } from './guest-discussion';
import { rateLimit, tooManyRequests } from './rate-limit';
import { deleteStoredKey } from './storage';
import { revokeAppleToken } from './mobile-apple';
import type { Invitation } from './types';

export type AccountSettings = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  googleLinked: boolean;
  appleLinked: boolean;
  hasPassword: boolean;
  timeZone: string;
};

type SettingsRow = {
  id: string; name: string; email: string; email_verified_at: Date | null;
  google_sub: string | null; apple_sub: string | null; password_enabled: boolean; time_zone: string;
};

export async function getAccountSettings(userId: string): Promise<AccountSettings | null> {
  const { rows: [row] } = await getPool().query<SettingsRow>(
    'select id, name, email, email_verified_at, google_sub, apple_sub, password_enabled, time_zone from users where id = $1',
    [userId],
  );
  return row ? {
    id: row.id, name: row.name, email: row.email, emailVerified: Boolean(row.email_verified_at),
    googleLinked: Boolean(row.google_sub), appleLinked: Boolean(row.apple_sub), hasPassword: row.password_enabled, timeZone: row.time_zone,
  } : null;
}

export function accountError(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function accountRequest(request: Request, mutation: boolean): Promise<
  { user: NonNullable<Awaited<ReturnType<typeof readSession>>> } | { response: NextResponse }
> {
  if (mutation) {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    let sameOrigin = false;
    try { sameOrigin = Boolean(origin && host && new URL(origin).host === host); } catch {}
    if (!sameOrigin || !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return { response: accountError('This request is not allowed.', 403) };
    }
  }
  const prefix = SESSION_COOKIE + '=';
  const token = request.headers.get('cookie')?.split(';').map((v) => v.trim())
    .find((v) => v.startsWith(prefix))?.slice(prefix.length);
  const user = await readSession(token, { fresh: true });
  if (!user) return { response: accountError('Sign in first.', 401) };
  if (mutation) {
    const gate = (await rateLimit('account-settings:' + user.id, 20, 15 * 60_000));
    if (!gate.ok) return { response: NextResponse.json(tooManyRequests(gate.retryAfterSeconds), {
      status: 429, headers: { 'Retry-After': String(gate.retryAfterSeconds) },
    }) };
  }
  return { user };
}

export async function refreshAccountSession(response: NextResponse, userId: string, version: string) {
  forgetUser(userId);
  response.cookies.set(SESSION_COOKIE, await issueSession(userId, version), sessionCookieOptions());
  return response;
}

export function validTimeZone(value: string): boolean {
  if (!value || value.length > 100) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }).format(0); return true; } catch { return false; }
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const digest = (password: string, salt: string) => scryptSync(password, salt, 64).toString('hex');

function accountActionOrigin(): URL | null {
  if (process.env.NODE_ENV === 'production') return appOrigin();
  // Local action links must return to the local app, even when APP_URL points
  // at production. Only accept loopback hosts in development.
  try {
    const configured = new URL(process.env.APP_URL?.trim() || 'http://localhost:3210');
    if (['localhost', '127.0.0.1', '[::1]'].includes(configured.hostname) &&
        ['http:', 'https:'].includes(configured.protocol) && !configured.username && !configured.password) return configured;
  } catch {}
  return new URL('http://localhost:3210');
}

export async function changeAccountPassword(userId: string, current: string, next: string): Promise<
  { version: string } | { error: string; status: number }
> {
  const error = validatePassword(next);
  if (error) return { error, status: 400 } as const;
  if (current.length > 200) return { error: 'Current password is incorrect.', status: 400 } as const;
  const pool = getPool();
  const { rows: [row] } = await pool.query<{ salt: string; hash: string; password_enabled: boolean }>(
    'select salt, hash, password_enabled from users where id = $1', [userId],
  );
  if (!row?.password_enabled) return { error: 'Set a password through password reset first.', status: 409 } as const;
  const attempt = Buffer.from(digest(current, row.salt), 'hex');
  const expected = Buffer.from(row.hash, 'hex');
  if (attempt.length !== expected.length || !timingSafeEqual(attempt, expected)) {
    return { error: 'Current password is incorrect.', status: 400 } as const;
  }
  const salt = randomBytes(16).toString('hex');
  const { rows: [updated] } = await pool.query<{ password_changed_at: Date }>(
    `update users set salt = $2, hash = $3, reset_hash = null, reset_expires = null,
       password_changed_at = greatest(clock_timestamp(), date_trunc('milliseconds', password_changed_at) + interval '1 millisecond')
     where id = $1 and hash = $4 returning password_changed_at`,
    [userId, salt, digest(next, salt), row.hash],
  );
  return updated ? { version: new Date(updated.password_changed_at).toISOString() } : { error: 'Account changed. Sign in again.', status: 409 } as const;
}

type Purpose = 'email_current' | 'email_new' | 'delete';

export async function sendAccountAction(
  userId: string, purpose: Purpose, recipient: string, targetEmail: string | null = null,
): Promise<boolean> {
  const setup = emailSetup();
  const origin = accountActionOrigin();
  if (!setup.provider || !origin) return false;
  const token = randomBytes(32).toString('base64url');
  const hash = hashToken(token);
  await getPool().query(
    `insert into account_action_tokens (token_hash, user_id, purpose, target_email, expires_at)
     values ($1, $2, $3, $4, clock_timestamp() + interval '30 minutes')
     on conflict (user_id, purpose) do update set token_hash = excluded.token_hash,
       target_email = excluded.target_email, expires_at = excluded.expires_at`,
    [hash, userId, purpose, targetEmail],
  );
  const link = new URL(purpose === 'delete' ? '/account/delete' : '/app/account', origin.origin);
  if (purpose === 'delete') link.hash = new URLSearchParams({ token }).toString();
  else link.searchParams.set('email_token', token);
  const subject = purpose === 'delete' ? 'Confirm Gatherly account deletion' : 'Confirm your Gatherly email change';
  try {
    await sendEmail(setup, {
      to: recipient, subject,
      text: [subject, '', purpose === 'delete' ? 'Open this link to review and confirm deletion. It expires in 30 minutes:' :
        'Open this link while signed in to your Gatherly account. It expires in 30 minutes:', link.href,
        '', 'If you did not request this, ignore this message.'].join('\n'),
    }, { timeoutMs: 5000 });
    return true;
  } catch {
    // Do not log addresses, links, tokens or provider responses.
    return false;
  }
}

/** Resolve the emailed bearer token without exposing account information. The
 * deletion transaction checks and consumes the same token again under lock. */
export async function deleteAccountWithToken(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return { error: 'Invalid or expired link.', status: 400 } as const;
  const { rows: [action] } = await getPool().query<{ user_id: string }>(
    `select user_id from account_action_tokens where token_hash = $1 and purpose = 'delete'
     and expires_at > clock_timestamp()`, [hashToken(token)],
  );
  if (!action) return { error: 'Invalid or expired link.', status: 400 } as const;
  return deleteAccount(action.user_id, token);
}

export async function confirmAccountEmail(userId: string, token: string): Promise<
  { status: 'verify_new' } | { status: 'updated'; version: string } | { error: string; status: number }
> {
  if (token.length > 100) return { error: 'Invalid or expired link.', status: 400 } as const;
  const client = await getPool().connect();
  let next: { recipient: string; target: string } | null = null;
  let version: string | null = null;
  try {
    await client.query('begin');
    const { rows: [user] } = await client.query<{ email: string }>('select email from users where id = $1 for update', [userId]);
    const { rows: [action] } = await client.query<{ purpose: Purpose; target_email: string | null }>(
      `select purpose, target_email from account_action_tokens
       where token_hash = $1 and user_id = $2 and expires_at > clock_timestamp()
         and purpose in ('email_current', 'email_new') for update`, [hashToken(token), userId],
    );
    if (!user || !action?.target_email) {
      await client.query('rollback');
      return { error: 'Invalid or expired link.', status: 400 } as const;
    }
    await client.query('delete from account_action_tokens where token_hash = $1', [hashToken(token)]);
    if (action.purpose === 'email_current') {
      next = { recipient: action.target_email, target: action.target_email };
    } else {
      const { rows: [updated] } = await client.query<{ password_changed_at: Date }>(
        `update users set email = $2, email_verified_at = clock_timestamp(), verify_hash = null,
          verify_expires = null, reset_hash = null, reset_expires = null,
          password_changed_at = greatest(clock_timestamp(), date_trunc('milliseconds', password_changed_at) + interval '1 millisecond')
         where id = $1 returning password_changed_at`, [userId, action.target_email],
      );
      version = new Date(updated.password_changed_at).toISOString();
      await client.query("delete from account_action_tokens where user_id = $1", [userId]);
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    if ((error as { code?: string }).code === '23505') return { error: 'That email is already in use.', status: 409 } as const;
    throw error;
  } finally { client.release(); }
  if (next) {
    if (!await sendAccountAction(userId, 'email_new', next.recipient, next.target)) {
      return { error: 'Could not send the confirmation. Please start again.', status: 503 } as const;
    }
    return { status: 'verify_new' } as const;
  }
  return { status: 'updated', version: version! } as const;
}

/** Remove account-linked content from other hosts' events without removing
 * their replies or changing the visibility of private threads. */
async function eraseDiscussionIdentity(client: PoolClient, userId: string) {
  const authorKey = 'host:' + userId;
  const { rows } = await client.query<{ id: string; document: { guestDiscussion: GuestDiscussion } }>(
    `select id, document from invitations where owner_id is distinct from $1 and (
       (document #> '{guestDiscussion,posts}') @> $3::jsonb or
       (document #> '{guestDiscussion,posts}') @> $4::jsonb or
       (document #> '{guestDiscussion,readAt}') ? $2::text or
       (document #> '{guestDiscussion,watching}') @> $5::jsonb
     ) for update`,
    [userId, authorKey, JSON.stringify([{ authorKey }]),
      JSON.stringify([{ reactions: [{ actor: authorKey }] }]), JSON.stringify([authorKey])],
  );
  for (const { id, document } of rows) {
    const discussion = document.guestDiscussion;
    delete discussion.readAt[authorKey];
    if (discussion.watching) discussion.watching = discussion.watching.filter(key => key !== authorKey);
    discussion.posts = discussion.posts.map(post => {
      if (post.authorKey === authorKey) return {
        ...post, authorKey: 'deleted:' + post.id, authorName: 'Deleted account',
        body: '', deleted: true, pinned: false, reactions: [],
      };
      if (post.reactions) post.reactions = post.reactions.filter(reaction => reaction.actor !== authorKey);
      return post;
    });
    await client.query(`update invitations set document = jsonb_set(document, '{guestDiscussion}', $2::jsonb) where id = $1`,
      [id, JSON.stringify(discussion)]);
  }
  const subjectKey = 'user:' + userId;
  await client.query('delete from moderation_blocks where blocker_key = $1 or subject_key = $1', [subjectKey]);
  // Preserve actioned targets so moderation still hides them. Replace keys
  // independently per report to retain the reporter uniqueness constraint.
  await client.query(
    `update moderation_reports set
       reporter_key = case when reporter_key = $1 then 'deleted:' || id::text else reporter_key end,
       subject_key = case when subject_key = $1 then 'deleted:' || id::text else subject_key end,
       reviewer_id = case when reviewer_id = $2 then null else reviewer_id end,
       details = case when reporter_key = $1 or subject_key = $1 or reviewer_id = $2 then '' else details end
     where reporter_key = $1 or subject_key = $1 or reviewer_id = $2`, [subjectKey, userId],
  );
}

export async function deleteAccount(userId: string, token?: string): Promise<{ error: string; status: number } | { ok: true }> {
  const client = await getPool().connect();
  let urls: string[] = [];
  let cameraKeys: string[] = [];
  try {
    await client.query('begin');
    const { rows: [user] } = await client.query<{ email: string; apple_sub: string | null; apple_refresh_token: string | null }>(
      'select email, apple_sub, apple_refresh_token from users where id = $1 for update', [userId],
    );
    if (!user) {
      await client.query('rollback');
      return { error: 'Account not found.', status: 404 };
    }
    const { rows: [billing] } = await client.query<{ blocked: boolean }>(
      'select exists(select 1 from checkout_intents where user_id = $1) as blocked', [userId],
    );
    if (billing.blocked) {
      await client.query('rollback');
      return { error: 'A payment is still being reconciled. Please try again after it settles or contact support.', status: 409 };
    }
    if (!token || token.length > 100) {
      await client.query('rollback');
      return { error: 'Invalid or expired link.', status: 400 };
    }
    const action = await client.query(
      `delete from account_action_tokens where user_id = $1 and token_hash = $2
       and purpose = 'delete' and expires_at > clock_timestamp() returning user_id`, [userId, hashToken(token)],
    );
    if (!action.rowCount) {
      await client.query('rollback');
      return { error: 'Invalid or expired link.', status: 400 };
    }
    if (user.apple_sub) {
      try {
        if (!user.apple_refresh_token) throw new Error('Missing Apple authorization');
        await revokeAppleToken(user.apple_refresh_token);
      } catch {
        await client.query('rollback');
        return { error: 'Apple authorization could not be revoked. Please retry or contact support.', status: 503 };
      }
    }
    // Hold owned rows stable while collecting their assets. Other hosts' events
    // remain intact, with only this account's co-host grant removed.
    const owned = await client.query<{ document: Invitation }>(
      'select document from invitations where owner_id = $1 for update', [userId],
    );
    const photos = await client.query<{ object_key: string | null; teaser_object_key: string | null }>(
      `select p.object_key, p.teaser_object_key from camera_photos p
       join camera_events e on e.id = p.event_id join invitations i on i.id = e.invitation_id
       where i.owner_id = $1 for update of p`, [userId],
    );
    await client.query(
      `update invitations i set co_host_grants = (
         select coalesce(jsonb_agg(g.value order by g.ordinality), '[]'::jsonb)
         from jsonb_array_elements(coalesce(i.co_host_grants, '[]'::jsonb)) with ordinality as g(value, ordinality)
         where not (coalesce(g.value->>'accountId', '') = $1 or
           (coalesce(g.value->>'accountId', '') = '' and lower(g.value->>'email') = lower($2)))
       ) where i.owner_id is distinct from $1 and (
         i.co_host_grants @> $3::jsonb or i.co_host_grants @> $4::jsonb
       )`, [userId, user.email, JSON.stringify([{ accountId: userId }]), JSON.stringify([{ email: user.email }])],
    );
    await eraseDiscussionIdentity(client, userId);
    await client.query('delete from content_rule_acceptances where actor_key = $1', ['user:' + userId]);
    await client.query('delete from invitations where owner_id = $1', [userId]);
    // Receipts retain provider identifiers for reconciliation and replay protection.
    // The purchase foreign key is set to NULL on account deletion.
    await client.query('delete from users where id = $1', [userId]);
    urls = owned.rows.flatMap(({ document }) => imageUrls(document));
    cameraKeys = photos.rows.flatMap(({ object_key, teaser_object_key }) => [object_key, teaser_object_key])
      .filter((key): key is string => Boolean(key));
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally { client.release(); }
  forgetUser(userId);
  await discardImages(urls).catch(() => undefined);
  // The shared orphan sweep retries failed object removals after its grace period.
  await Promise.all(cameraKeys.map(key => deleteStoredKey(`camera:${key}`).catch(() => undefined)));
  return { ok: true };
}

export async function accountDeletionBlock(userId: string): Promise<string | null> {
  const { rows: [row] } = await getPool().query<{ billing: boolean }>(
    `select exists(select 1 from checkout_intents where user_id = u.id) as billing
     from users u where id = $1`, [userId],
  );
  if (!row) return 'Account not found.';
  if (row.billing) return 'A payment is still being reconciled. Please try again after it settles or contact support.';
  return null;
}
