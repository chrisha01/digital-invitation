import { createHash, createHmac, sign } from 'node:crypto';
import { forgetUser } from './auth';
import { getPool } from './db';
import { planRank } from './plan-caps';

export type PlayPlan = 'letter' | 'suite';
const PACKAGE = 'com.withgatherly.mobile';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const validProduct = (s: string) => /^[a-z0-9][a-z0-9._]{0,149}$/.test(s);

export function playConfig() {
  const letter = process.env.GOOGLE_PLAY_PRODUCT_LETTER?.trim() || '';
  const suite = process.env.GOOGLE_PLAY_PRODUCT_SUITE?.trim() || '';
  const secret = process.env.GOOGLE_PLAY_ACCOUNT_BINDING_SECRET?.trim() || '';
  const credentials = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim() || '';
  const audience = process.env.GOOGLE_PLAY_PUBSUB_AUDIENCE?.trim() || '';
  const pushAccount = process.env.GOOGLE_PLAY_PUBSUB_SERVICE_ACCOUNT?.trim() || '';
  if (!validProduct(letter) || !validProduct(suite) || letter === suite || secret.length < 32 || !credentials ||
      !audience.startsWith('https://') || !pushAccount.endsWith('.gserviceaccount.com')) return null;
  let account: { client_email?: unknown; private_key?: unknown };
  try { account = JSON.parse(credentials); } catch { return null; }
  if (!account || typeof account !== 'object') return null;
  if (typeof account.client_email !== 'string' || !account.client_email.endsWith('.gserviceaccount.com') ||
      typeof account.private_key !== 'string' || !account.private_key.includes('PRIVATE KEY')) return null;
  return { products: { letter, suite }, secret, email: account.client_email, key: account.private_key };
}
type Config = NonNullable<ReturnType<typeof playConfig>>;

export function playAccountId(config: Config, userId: string) {
  // Stable, non-PII identifier. Play returns it in the verified purchase.
  return createHmac('sha256', config.secret).update(`gatherly-play-account-v1:${userId}`).digest('hex');
}
export async function registerPlayAccount(config: Config, userId: string) {
  const id = playAccountId(config, userId);
  await getPool().query(`insert into google_play_accounts (account_id, user_id) values ($1, $2)
    on conflict (account_id) do nothing`, [id, userId]);
  return id;
}
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
function validToken(token: unknown): token is string {
  return typeof token === 'string' && token.length >= 10 && token.length <= 4096 && /^[\x21-\x7e]+$/.test(token);
}
async function lockToken(client: import('pg').PoolClient, hash: string) {
  await client.query('select pg_advisory_xact_lock(hashtext($1))', [hash]);
}
let cached: { key: string; token: string; expires: number } | null = null;
async function accessToken(config: Config) {
  const key = createHash('sha256').update(config.email).update(config.key).digest('hex');
  if (cached?.key === key && cached.expires > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const encode = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: config.email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
  const assertion = `${unsigned}.${sign('RSA-SHA256', Buffer.from(unsigned), config.key).toString('base64url')}`;
  const response = await fetch(TOKEN_URL, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!response.ok) throw new Error('Play authentication unavailable');
  const data = await response.json() as { access_token?: string; expires_in?: number };
  if (!data.access_token || !Number.isFinite(data.expires_in) || !data.expires_in || data.expires_in <= 0) throw new Error('Play authentication unavailable');
  cached = { key, token: data.access_token, expires: Date.now() + Math.min(data.expires_in, 3600) * 1000 };
  return cached.token;
}
async function playRequest(config: Config, product: string, token: string, acknowledge = false) {
  const path = `${API}/${PACKAGE}/purchases/products/${encodeURIComponent(product)}/tokens/${encodeURIComponent(token)}${acknowledge ? ':acknowledge' : ''}`;
  return fetch(path, { method: acknowledge ? 'POST' : 'GET', redirect: 'error', cache: 'no-store',
    signal: AbortSignal.timeout(10_000), headers: { authorization: `Bearer ${await accessToken(config)}`,
      ...(acknowledge ? { 'content-type': 'application/json' } : {}) }, ...(acknowledge ? { body: '{}' } : {}) });
}

/** Only Google-verified, account-bound completed purchases can raise a plan. */
export async function verifyPlayPurchase(config: Config, userId: string, product: unknown, token: unknown) {
  const plan: PlayPlan | null = product === config.products.letter ? 'letter' : product === config.products.suite ? 'suite' : null;
  if (!plan || !validToken(token)) return 'invalid' as const;
  const response = await playRequest(config, config.products[plan], token);
  if (response.status === 400 || response.status === 404 || response.status === 410) return 'invalid' as const;
  if (!response.ok) throw new Error('Play verification unavailable');
  const purchase = await response.json() as { purchaseState?: number; acknowledgementState?: number; consumptionState?: number;
    obfuscatedExternalAccountId?: string; quantity?: number; purchaseType?: number; productId?: string;
    purchaseToken?: string; refundableQuantity?: number };
  if (purchase.purchaseState !== 0 || purchase.obfuscatedExternalAccountId !== playAccountId(config, userId) ||
      (purchase.quantity !== undefined && purchase.quantity !== 1) || purchase.consumptionState !== 0 ||
      (purchase.productId !== undefined && purchase.productId !== product) ||
      (purchase.purchaseToken !== undefined && purchase.purchaseToken !== token) || purchase.refundableQuantity === 0 ||
      (purchase.purchaseType !== undefined && !(purchase.purchaseType === 0 && process.env.GOOGLE_PLAY_ALLOW_TEST_PURCHASES === '1'))) return 'invalid' as const;
  const hash = tokenHash(token);
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await lockToken(client, hash);
    if ((await client.query('select 1 from google_play_voids where token_hash = $1', [hash])).rowCount) {
      await client.query('rollback'); return 'invalid' as const;
    }
    const user = await client.query<{ plan: string }>('select plan from users where id = $1 for update', [userId]);
    if (!user.rows[0]) { await client.query('rollback'); return 'invalid' as const; }
    await client.query(`insert into google_play_accounts (account_id, user_id, baseline_plan) values ($1, $2, $3)
      on conflict (account_id) do update set baseline_plan = coalesce(google_play_accounts.baseline_plan, excluded.baseline_plan)`,
    [playAccountId(config, userId), userId, user.rows[0].plan]);
    await client.query(`insert into google_play_purchases (token_hash, user_id, product_id, plan)
      values ($1, $2, $3, $4) on conflict (token_hash) do nothing`, [hash, userId, product, plan]);
    const receipt = await client.query<{ user_id: string | null; product_id: string; revoked_at: Date | null }>(
      'select user_id, product_id, revoked_at from google_play_purchases where token_hash = $1', [hash]);
    if (receipt.rows[0]?.user_id !== userId || receipt.rows[0]?.product_id !== product || receipt.rows[0]?.revoked_at) {
      await client.query('rollback'); return 'invalid' as const;
    }
    if (planRank(user.rows[0].plan) < planRank(plan)) await client.query('update users set plan = $2 where id = $1', [userId, plan]);
    await client.query('commit');
    forgetUser(userId);
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally { client.release(); }
  // Acknowledge only after the durable entitlement is committed. On failure,
  // return an error so the client retries; the receipt makes this idempotent.
  if (purchase.acknowledgementState !== 1) {
    const ack = await playRequest(config, config.products[plan], token, true);
    if (!ack.ok) throw new Error('Play acknowledgement unavailable');
  }
  return 'confirmed' as const;
}

/** Recover a purchase even if the app was closed before delivering its token. */
export async function processPlayNotification(config: Config, product: unknown, token: unknown) {
  if ((product !== config.products.letter && product !== config.products.suite) || !validToken(token)) return;
  const response = await playRequest(config, product, token);
  if (response.status === 410) return;
  if (!response.ok) throw new Error('Play verification unavailable');
  const data = await response.json() as { obfuscatedExternalAccountId?: string; purchaseState?: number };
  if (data.purchaseState === 2) throw new Error('Play purchase is not ready');
  if (data.purchaseState !== 0 || !data.obfuscatedExternalAccountId || !/^[a-f0-9]{64}$/.test(data.obfuscatedExternalAccountId)) return;
  const result = await getPool().query<{ user_id: string }>(
    'select user_id from google_play_accounts where account_id = $1', [data.obfuscatedExternalAccountId]);
  if (result.rows[0]) await verifyPlayPurchase(config, result.rows[0].user_id, product, token);
}

/** Process an authenticated, full-void notification. Other providers remain intact. */
export async function revokePlayPurchase(token: unknown) {
  if (!validToken(token)) return;
  const hash = tokenHash(token);
  const client = await getPool().connect();
  let changedUser: string | null = null;
  try {
    await client.query('begin');
    await lockToken(client, hash);
    await client.query('insert into google_play_voids (token_hash) values ($1) on conflict do nothing', [hash]);
    const receipt = await client.query<{ user_id: string | null; plan: PlayPlan }>(
      'select user_id, plan from google_play_purchases where token_hash = $1', [hash]);
    const row = receipt.rows[0];
    if (row?.user_id) {
      const user = await client.query<{ plan: string }>('select plan from users where id = $1 for update', [row.user_id]);
      await client.query('update google_play_purchases set revoked_at = coalesce(revoked_at, now()) where token_hash = $1', [hash]);
      if (user.rows[0]) {
        const grants = await client.query<{ plan: string }>(`select baseline_plan as plan from google_play_accounts where user_id = $1
          union all select plan from google_play_purchases where user_id = $1 and revoked_at is null
          union all select plan from purchases where user_id = $1`, [row.user_id]);
        const best = grants.rows.reduce((p, grant) => planRank(grant.plan) > planRank(p) ? grant.plan : p, 'note');
        // Preserve a higher current plan, which may have been granted manually.
        if (planRank(user.rows[0].plan) <= planRank(row.plan) && planRank(best) < planRank(user.rows[0].plan)) {
          await client.query('update users set plan = $2 where id = $1', [row.user_id, best]);
          changedUser = row.user_id;
        }
      }
    } else if (row) {
      await client.query('update google_play_purchases set revoked_at = coalesce(revoked_at, now()) where token_hash = $1', [hash]);
    }
    await client.query('commit');
    if (changedUser) forgetUser(changedUser);
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally { client.release(); }
}
