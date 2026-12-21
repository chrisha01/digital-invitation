import { createHash } from 'node:crypto';
import { getPool } from './db';

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };
let nextCleanupAt = 0;

function scheduleCleanup(): void {
  const now = Date.now();
  if (now < nextCleanupAt) return;
  nextCleanupAt = now + 60_000;
  void getPool().query(
    'delete from shared_rate_limits where expires_at < now() and key_hash in (select key_hash from shared_rate_limits where expires_at < now() order by expires_at limit 200)',
  ).catch(() => undefined);
}

/** Atomic across workers. A database failure denies the request. */
export async function sharedLimit(key: string, limit: number, windowMs: number, tokenBucket: boolean): Promise<RateLimitResult> {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1) {
    return { ok: false, retryAfterSeconds: 30 };
  }
  try {
    const hash = createHash('sha256').update((tokenBucket ? 'tokens:' : 'window:') + key).digest('hex');
    const pool = getPool();
    if (tokenBucket) {
      const balance = `least($3::double precision, shared_rate_limits.value +
        greatest(0, extract(epoch from (statement_timestamp() - shared_rate_limits.updated_at)) * 1000)
          * $3::double precision / $2::double precision)`;
      const { rows } = await pool.query<{ allowed: boolean; value: number }>(
        `insert into shared_rate_limits (key_hash, value, allowed, updated_at, expires_at)
         values ($1, $3::double precision - 1, true, statement_timestamp(),
           statement_timestamp() + $2::double precision * interval '1 millisecond')
         on conflict (key_hash) do update set
           value = case when shared_rate_limits.expires_at <= statement_timestamp() then $3::double precision - 1
             when ${balance} >= 1 then ${balance} - 1 else ${balance} end,
           allowed = shared_rate_limits.expires_at <= statement_timestamp() or ${balance} >= 1,
           updated_at = greatest(shared_rate_limits.updated_at, statement_timestamp()),
           expires_at = greatest(shared_rate_limits.updated_at, statement_timestamp()) + $2::double precision * interval '1 millisecond'
         returning allowed, value`, [hash, windowMs, limit],
      );
      scheduleCleanup();
      return rows[0].allowed ? { ok: true } : {
        ok: false, retryAfterSeconds: Math.max(1, Math.ceil((1 - rows[0].value) * windowMs / limit / 1000)),
      };
    }
    const { rows } = await pool.query<{ allowed: boolean; retry: number }>(
      `insert into shared_rate_limits (key_hash, value, allowed, updated_at, expires_at)
       values ($1, 1, true, statement_timestamp(), statement_timestamp() + $2::double precision * interval '1 millisecond')
       on conflict (key_hash) do update set
         value = case when shared_rate_limits.expires_at <= statement_timestamp() then 1
           else least(shared_rate_limits.value + 1, $3::double precision + 1) end,
         allowed = shared_rate_limits.expires_at <= statement_timestamp() or shared_rate_limits.value < $3,
         updated_at = statement_timestamp(),
         expires_at = case when shared_rate_limits.expires_at <= statement_timestamp()
           then statement_timestamp() + $2::double precision * interval '1 millisecond' else shared_rate_limits.expires_at end
       returning allowed, greatest(1, ceil(extract(epoch from (expires_at - statement_timestamp()))))::int as retry`,
      [hash, windowMs, limit],
    );
    scheduleCleanup();
    return rows[0].allowed ? { ok: true } : { ok: false, retryAfterSeconds: rows[0].retry };
  } catch {
    return { ok: false, retryAfterSeconds: 30 };
  }
}
