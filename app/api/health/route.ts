import { NextResponse } from 'next/server';
import type { PoolClient } from 'pg';
import { getPool } from '@/lib/db';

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
    const reason = NETWORK_REASONS[code] ?? POSTGRES_REASONS[code];
    if (reason) return reason;
  }

  return 'error';
}

/**
 * Probe the database with a hard timeout. Returns latency in ms when the DB
 * responds in time, otherwise throws so the GET handler returns 503.
 */
async function probeDatabase(): Promise<number> {
  const started = Date.now();
  let timer: NodeJS.Timeout | undefined;

  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ProbeTimeoutError()), PROBE_TIMEOUT_MS);
    timer.unref?.();
  });
  // The deadline can lose the race to a connection error; keep that rejection
  // from surfacing as an unhandled one.
  deadline.catch(() => undefined);

  const connecting = getPool().connect();
  let client: PoolClient;
  try {
    client = await Promise.race([connecting, deadline]);
  } catch (error) {
    // The deadline won but the socket may still complete its handshake later;
    // hand that connection back rather than leaking one per timed-out probe.
    connecting.then((late) => late.release()).catch(() => undefined);
    throw error;
  }

  try {
    await client.query('begin');
    try {
      await Promise.race([client.query('select 1'), deadline]);
      await client.query('rollback');
      return Date.now() - started;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    }
  } finally {
    client.release();
    if (timer) clearTimeout(timer);
  }
}

export async function GET() {
  const headers = { 'cache-control': 'no-store' };

  try {
    const latencyMs = await probeDatabase();
    return NextResponse.json({ status: 'ok', database: 'up', latencyMs }, { headers });
  } catch (error) {
    const reason = classifyFailure(error);
    // Log the real reason, answer with something that cannot leak the connection
    // string to whoever can reach this route.
    console.error('health: database probe failed:', error instanceof Error ? error.message : error);
    return NextResponse.json(
      { status: 'degraded', database: 'down', reason },
      { status: 503, headers },
    );
  }
}
