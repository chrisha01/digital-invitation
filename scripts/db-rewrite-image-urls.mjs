import { Pool as PgPool } from 'pg';
import { Pool as NeonPool } from '@neondatabase/serverless';
import WsSocket from 'ws';

const apply = process.argv.includes('--apply');
const help = process.argv.includes('--help') || process.argv.includes('-h');
const allowed = new Set(['--apply', '--dry-run', '--help', '-h']);
const unknown = process.argv.slice(2).find((arg) => !allowed.has(arg));

if (help) {
  console.log('Usage: npm run db:rewrite-image-urls [-- --dry-run|--apply]');
  console.log('Dry-run is the default. --apply writes matching legacy invitation URLs to Postgres.');
  process.exit(0);
}
if (unknown || (apply && process.argv.includes('--dry-run'))) {
  console.error(unknown ? 'Unknown option: ' + unknown : 'Choose either --dry-run or --apply.');
  process.exit(2);
}

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  console.error('DATABASE_URL is not set. Load it from a protected environment and retry.');
  process.exit(1);
}

const rawBase = process.env.S3_PUBLIC_BASE_URL?.trim();
if (!rawBase) {
  console.error('S3_PUBLIC_BASE_URL is not set. Set it to the previous direct-image URL base and retry.');
  process.exit(1);
}

let legacyBase;
try {
  legacyBase = new URL(rawBase);
} catch {
  console.error('S3_PUBLIC_BASE_URL must be an absolute HTTP(S) URL without credentials, query, or fragment.');
  process.exit(1);
}
if (
  !['https:', 'http:'].includes(legacyBase.protocol) ||
  legacyBase.username ||
  legacyBase.password ||
  legacyBase.search ||
  legacyBase.hash
) {
  console.error('S3_PUBLIC_BASE_URL must be an absolute HTTP(S) URL without credentials, query, or fragment.');
  process.exit(1);
}

legacyBase.pathname = legacyBase.pathname.replace(/\/+$/, '') || '/';
const basePath = legacyBase.pathname === '/' ? '' : legacyBase.pathname;
const legacyPrefix = legacyBase.origin + basePath + '/';

const neonHost = (() => {
  try {
    return /\.neon\.tech$/i.test(new URL(connectionString).hostname);
  } catch {
    return false;
  }
})();
const pool = neonHost
  ? new NeonPool({
      connectionString,
      max: 1,
      webSocketConstructor: globalThis.WebSocket ?? WsSocket,
    })
  : new PgPool({ connectionString, max: 1, connectionTimeoutMillis: 15_000 });

const slots = [
  { column: 'card_photo', path: ['card', 'photo'], name: 'card.photo' },
  { column: 'card_portrait', path: ['card', 'portrait'], name: 'card.portrait' },
  { column: 'backdrop_image', path: ['backdrop', 'image'], name: 'backdrop.image' },
];

/** Only URLs from this configured base and the app's invitation key namespace qualify. */
function replacementFor(value) {
  if (typeof value !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (
    parsed.origin !== legacyBase.origin ||
    parsed.username ||
    parsed.password ||
    !parsed.pathname.startsWith(legacyPrefix.slice(legacyBase.origin.length))
  ) {
    return null;
  }

  const encodedKey = parsed.pathname.slice(basePath.length + 1);
  let key;
  try {
    key = encodedKey.split('/').map(decodeURIComponent).join('/');
  } catch {
    return null;
  }
  if (!/^invitations\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9-]+\.(?:jpg|png|webp|gif|avif)$/i.test(key)) {
    return null;
  }
  return '/api/images/' + key.split('/').map(encodeURIComponent).join('/');
}

let rewrittenRows = 0;
let rewrittenSlots = 0;
let skippedSlots = 0;
let wouldRewriteRows = 0;
let wouldRewriteSlots = 0;
const samples = [];

try {
  const { rows } = await pool.query(
    "select id, document #>> '{card,photo}' as card_photo, " +
    "document #>> '{card,portrait}' as card_portrait, " +
    "document #>> '{backdrop,image}' as backdrop_image from invitations " +
    "where left(document #>> '{card,photo}', char_length($1)) = $1 " +
    "or left(document #>> '{card,portrait}', char_length($1)) = $1 " +
    "or left(document #>> '{backdrop,image}', char_length($1)) = $1 " +
    "order by created_at",
    [legacyPrefix],
  );

  for (const row of rows) {
    const changes = slots.flatMap((slot) => {
      const before = row[slot.column];
      const after = replacementFor(before);
      return after ? [{ ...slot, before, after }] : [];
    });
    if (!changes.length) continue;

    wouldRewriteRows += 1;
    wouldRewriteSlots += changes.length;
    if (samples.length < 10) samples.push({ id: row.id, slots: changes.map((change) => change.name) });
    if (!apply) continue;

    const client = await pool.connect();
    let transactionOpen = false;
    try {
      await client.query('begin');
      transactionOpen = true;
      let rowChanged = false;
      for (const change of changes) {
        const result = await client.query(
          "update invitations " +
          "set document = jsonb_set(document, $2::text[], to_jsonb($3::text)) " +
          "where id = $1 and document #> $2::text[] = to_jsonb($4::text)",
          [row.id, change.path, change.after, change.before],
        );
        if (result.rowCount !== 1) {
          skippedSlots += 1;
          continue;
        }
        rewrittenSlots += 1;
        rowChanged = true;
      }

      if (rowChanged) {
        const updatedAt = new Date().toISOString();
        await client.query(
          "update invitations " +
          "set document = jsonb_set(document, '{updatedAt}', to_jsonb($2::text)), " +
          "updated_at = $2::timestamptz where id = $1",
          [row.id, updatedAt],
        );
        rewrittenRows += 1;
      }
      await client.query('commit');
      transactionOpen = false;
    } catch (error) {
      if (transactionOpen) await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  console.log((neonHost ? 'Neon WebSocket' : 'PostgreSQL') + ' database connection succeeded.');
  if (!apply) {
    console.log('Dry run: would rewrite ' + wouldRewriteSlots + ' slot(s) across ' + wouldRewriteRows + ' invitation row(s); no data was changed.');
    if (samples.length) {
      console.log('Sample matches (invitation ID and slot only):');
      for (const item of samples) console.log('  ' + item.id + ': ' + item.slots.join(', '));
    }
    console.log('Back up the database, then rerun with --apply to write changes.');
  } else {
    console.log('Applied: rewrote ' + rewrittenSlots + ' slot(s) across ' + rewrittenRows + ' invitation row(s); ' + skippedSlots + ' slot(s) changed concurrently and were skipped.');
    if (samples.length) {
      console.log('Sample processed rows (invitation ID and slot only):');
      for (const item of samples) console.log('  ' + item.id + ': ' + item.slots.join(', '));
    }
    if (rewrittenSlots !== wouldRewriteSlots) {
      console.log('Some URLs were not rewritten because their stored values changed during the migration; rerun the dry-run to inspect remaining matches.');
    }
  }
} catch {
  console.error('Image URL rewrite failed. The current row transaction was rolled back; check database connectivity and permissions.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
