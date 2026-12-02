import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Pool as PgPool } from 'pg';
import { Pool as NeonPool } from '@neondatabase/serverless';
import WsSocket from 'ws';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  console.error('DATABASE_URL is not set. Add your Neon connection string to .env first.');
  process.exit(1);
}

const NEON_HOST = /\.neon\.tech$/i;

function isNeon(value) {
  try {
    return NEON_HOST.test(new URL(value).hostname);
  } catch {
    return false;
  }
}

// Same two drivers as lib/db.ts. A Neon database is reached over a secure
// WebSocket on port 443, so migrations also work on shared hosts that drop
// outbound traffic to 5432 (which only plain `pg` uses).
const neon = isNeon(connectionString);
const nativeWebSocket = globalThis.WebSocket;
const pool = neon
  ? new NeonPool({
      connectionString,
      max: 1,
      webSocketConstructor: nativeWebSocket ?? WsSocket,
    })
  : new PgPool({ connectionString, max: 1, connectionTimeoutMillis: 15_000 });

const dir = path.join(process.cwd(), 'db', 'migrations');
const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort();

// One client for the whole run: each file is applied in its own transaction,
// which needs every statement on the same connection.
const client = await pool.connect();

try {
  await client.query(`
    create table if not exists schema_migrations (
      version    text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const applied = new Set(
    (await client.query('select version from schema_migrations')).rows.map((row) => row.version),
  );

  for (const file of files) {
    if (applied.has(file)) {
      console.log(`- ${file} (already applied)`);
      continue;
    }
    const sql = await readFile(path.join(dir, file), 'utf8');
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query('insert into schema_migrations (version) values ($1)', [file]);
      await client.query('commit');
      console.log(`+ ${file}`);
    } catch (error) {
      await client.query('rollback');
      throw error;
    }
  }
} finally {
  client.release();
  await pool.end();
}
