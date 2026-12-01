import { Pool as PgPool, type Pool } from 'pg';
import { Pool as NeonPool } from '@neondatabase/serverless';
import WsSocket from 'ws';

/**
 * One pool for the whole process, created on first use. Next imports every route
 * during `next build` but never queries then, so the connection string is only
 * required once something actually talks to Postgres.
 *
 * The pool lives on globalThis because `next dev` re-evaluates server modules
 * after every edit: a module-level pool would be thrown away and the next
 * request would pay a fresh TLS + login round trip to the database (seconds on
 * a remote Neon instance).
 *
 * Two drivers, chosen from the connection string. A Neon database is reached
 * over a secure WebSocket on port 443, which shared hosts that drop outbound
 * traffic to 5432 still allow; a local Postgres is reached with plain `pg`.
 * Both expose the same `query` / `connect` shape, so callers never know.
 */
const globalForDb = globalThis as typeof globalThis & { __gatherlyPool?: Pool };

const NEON_HOST = /\.neon\.tech$/i;

function isNeon(connectionString: string): boolean {
  try {
    return NEON_HOST.test(new URL(connectionString).hostname);
  } catch {
    return false;
  }
}

function createNeonPool(connectionString: string, max: number): Pool {
  // Node 22 has a global WebSocket; older versions fall back to the `ws`
  // package, which is why it is a runtime dependency rather than a dev one.
  const native = (globalThis as { WebSocket?: unknown }).WebSocket;
  const options = {
    connectionString,
    max,
    webSocketConstructor: native ?? (WsSocket as unknown as typeof WebSocket),
  } as unknown as ConstructorParameters<typeof NeonPool>[0];
  return new NeonPool(options) as unknown as Pool;
}

export function getPool(): Pool {
  const pool = globalForDb.__gatherlyPool;
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not set. Put your Postgres connection string in .env and restart the server.',
    );
  }

  const max = Number(process.env.PG_POOL_MAX ?? 5);
  const created = isNeon(connectionString)
    ? createNeonPool(connectionString, max)
    : new PgPool({
        connectionString,
        max,
        // A remote database costs ~250ms per round trip, and a closed connection
        // costs seconds to reopen, so keep idle connections around between taps.
        idleTimeoutMillis: 10 * 60_000,
        connectionTimeoutMillis: 10_000,
        keepAlive: true,
      });

  // A pooled client can die between queries; log it rather than crash the process.
  if (typeof created.on === 'function') {
    created.on('error', (error: Error) => {
      console.error('postgres pool error:', error.message);
    });
  }

  globalForDb.__gatherlyPool = created;
  return created;
}
