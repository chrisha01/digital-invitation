import { NextResponse } from 'next/server';
import type { PoolClient } from 'pg';
import { getPool } from '@/lib/db';
// Packer and CI require this embedded list to match db/migrations exactly.
import requiredMigrations from './required-migrations.json';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * A load balancer wants a fast, honest answer. The pool's own connect timeout is
 * ten seconds, which is longer than any probe will wait, so the query is raced
 * against a shorter deadline of our own. Four seconds rather than two because
 * Neon suspends an idle compute: the first probe after a quiet spell genuinely
 * takes around two seconds to wake it and should still report healthy.
 */
const PROBE_TIMEOUT_MS = 4_000;

/**
 * Short reason codes for the response body. They tell you which layer failed
 * without exposing the host, port, user or password to anyone who can reach the
 * route.
 */
type DbFailureReason =
  | 'unset'
  | 'timeout'
  | 'dns'
  | 'auth'
  | 'refused'
  | 'ssl'
  | 'error';

class ProbeTimeoutError extends Error {
  constructor() {
    super('database probe timed out');
    this.name = 'ProbeTimeoutError';
  }
}

/** Socket-level errno values Node attaches to the connection error. */
const NETWORK_REASONS: Record<string, DbFailureReason> = {
  ENOTFOUND: 'dns',
  EAI_AGAIN: 'dns',
  ECONNREFUSED: 'refused',
  ECONNRESET: 'refused',
  EHOSTUNREACH: 'refused',
  ENETUNREACH: 'refused',
  ETIMEDOUT: 'timeout',
  CERT_HAS_EXPIRED: 'ssl',
  DEPTH_ZERO_SELF_SIGNED_CERT: 'ssl',
  SELF_SIGNED_CERT_IN_CHAIN: 'ssl',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'ssl',
  ERR_TLS_CERT_ALTNAME_INVALID: 'ssl',
};

/** Postgres SQLSTATE codes that mean the credentials were rejected. */
const POSTGRES_REASONS: Record<string, DbFailureReason> = {
  '28P01': 'auth',
  '28000': 'auth',
};

function classifyFailure(error: unknown): DbFailureReason {
  if (!process.env.DATABASE_URL?.trim()) return 'unset';
  if (error instanceof ProbeTimeoutError) return 'timeout';

  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code === 'string') {
    if (Object.hasOwn(NETWORK_REASONS, code)) return NETWORK_REASONS[code];
    if (Object.hasOwn(POSTGRES_REASONS, code)) return POSTGRES_REASONS[code];
  }

  return 'error';
}

/** Use a single query and include both acquisition and SQL in the deadline. */
async function probeDatabase(): Promise<{ schemaCurrent: boolean; latencyMs: number }> {
  const started = Date.now();
  let timer: NodeJS.Timeout | undefined;
  let client: PoolClient | undefined;
  let discard = false;

  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ProbeTimeoutError()), PROBE_TIMEOUT_MS);
    timer.unref?.();
  });

  try {
    const connecting = getPool().connect();
    try {
      client = await Promise.race([connecting, deadline]);
    } catch (error) {
      // A socket that completes its handshake after the deadline still belongs
      // to the pool; give it back rather than leaking a slot.
      void connecting.then((late) => late.release()).catch(() => undefined);
      throw error;
    }

    try {
      const { rows } = await Promise.race([
        client.query<{ version: string }>('select version from schema_migrations'), deadline,
      ]);
      const applied = new Set(rows.map(({ version }) => version));
      return { schemaCurrent: requiredMigrations.every((name) => applied.has(name)), latencyMs: Date.now() - started };
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      // Undefined table: reachable database, but migrations have not started.
      if (code === '42P01') return { schemaCurrent: false, latencyMs: Date.now() - started };
      // Never return a client that still has an in-flight query to the pool.
      discard = error instanceof ProbeTimeoutError;
      throw error;
    }
  } finally {
    clearTimeout(timer);
    if (discard) client?.release(true);
    else client?.release();
  }
}

export async function GET() {
  const headers = { 'cache-control': 'no-store' };

  try {
    const { schemaCurrent, latencyMs } = await probeDatabase();
    if (!schemaCurrent) {
      return NextResponse.json(
        { status: 'degraded', database: 'up', schema: 'pending', reason: 'schema' },
        { status: 503, headers },
      );
    }
    return NextResponse.json({ status: 'ok', database: 'up', schema: 'current', latencyMs }, { headers });
  } catch (error) {
    const reason = classifyFailure(error);
    console.error('health: database probe failed:', reason);
    return NextResponse.json(
      { status: 'degraded', database: 'down', reason },
      { status: 503, headers },
    );
  }
}
