import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { Pool as NeonPool } from '@neondatabase/serverless';
import WsSocket from 'ws';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import QRCode from 'qrcode';

const { Pool: PgPool } = pg;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAX_UPLOAD_BYTES = 6_000_000;
const MAX_JSON_BYTES = 8_100_000;
function positiveSetting(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}
// The database enforces the event cap across workers. These additional limits
// bound work in each process before buffering images or contacting storage.
const MAX_EVENT_PHOTOS = positiveSetting('CAMERA_MAX_EVENT_PHOTOS', 10_000);
const MAX_ACTIVE_UPLOADS = positiveSetting('CAMERA_MAX_ACTIVE_UPLOADS', 24);
const UPLOADS_PER_MINUTE = positiveSetting('CAMERA_UPLOADS_PER_MINUTE', 600);
const uploadWindows = new Map();
let activeUploads = 0;

function beginUpload(request, eventId) {
  const now = Date.now();
  // Use the socket peer unless a trusted proxy is explicitly configured at
  // the edge. Never trust arbitrary client-supplied forwarding headers.
  const key = `${eventId}:${request.socket.remoteAddress ?? 'unknown'}`;
  if (uploadWindows.size >= 4096) {
    for (const [entry, window] of uploadWindows) {
      if (window.until <= now) uploadWindows.delete(entry);
    }
    if (!uploadWindows.has(key) && uploadWindows.size >= 4096) {
      throw new HttpError(429, 'The camera is busy. Please try again shortly.');
    }
  }
  let window = uploadWindows.get(key);
  if (!window || window.until <= now) {
    window = { count: 0, until: now + 60_000 };
    uploadWindows.set(key, window);
  }
  if (window.count >= UPLOADS_PER_MINUTE || activeUploads >= MAX_ACTIVE_UPLOADS) {
    throw new HttpError(429, 'The camera is busy. Please try again shortly.');
  }
  window.count++;
  activeUploads++;
  return () => { activeUploads--; };
}
const GUEST_COOKIE = 'gatherly_camera_guest';
const HOST_COOKIE = 'gatherly_camera_host';
// Keep in sync with lib/content-rules.ts when the published rules change.
const CONTENT_RULES_VERSION = '2026-12-19';
const gatherlyUrl = new URL(
  process.env.GATHERLY_PUBLIC_URL?.trim() ||
    (process.env.NODE_ENV === 'production' ? 'https://withgatherly.com' : 'http://localhost:3210'),
);
if (
  !['http:', 'https:'].includes(gatherlyUrl.protocol) ||
  gatherlyUrl.username ||
  gatherlyUrl.password ||
  gatherlyUrl.pathname !== '/' ||
  gatherlyUrl.search ||
  gatherlyUrl.hash ||
  (process.env.NODE_ENV === 'production' && gatherlyUrl.protocol !== 'https:')
) {
  throw new Error('GATHERLY_PUBLIC_URL must be an HTTPS origin in production.');
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function requiredEnv(name, minimumLength = 1) {
  const value = process.env[name]?.trim();
  if (!value || Buffer.byteLength(value) < minimumLength) {
    throw new Error(`${name} must be configured${minimumLength > 1 ? ` with at least ${minimumLength} characters` : ''}.`);
  }
  return value;
}

const publicUrl = new URL(requiredEnv('CAMERA_PUBLIC_URL'));
if (
  !['http:', 'https:'].includes(publicUrl.protocol) ||
  publicUrl.username ||
  publicUrl.password ||
  publicUrl.pathname !== '/' ||
  publicUrl.search ||
  publicUrl.hash ||
  (process.env.NODE_ENV === 'production' && publicUrl.protocol !== 'https:')
) {
  throw new Error('CAMERA_PUBLIC_URL must be an HTTPS origin in production.');
}
const publicOrigin = publicUrl.origin;
const integrationSecret = requiredEnv('CAMERA_INTEGRATION_SECRET', 32);
const sessionSecret = requiredEnv('CAMERA_SESSION_SECRET', 32);
if (integrationSecret === sessionSecret) {
  throw new Error('CAMERA_INTEGRATION_SECRET and CAMERA_SESSION_SECRET must be different values.');
}

const databaseUrl = requiredEnv('DATABASE_URL');
const dbIsNeon = (() => {
  try {
    return /\.neon\.tech$/i.test(new URL(databaseUrl).hostname);
  } catch {
    return false;
  }
})();
const pool = dbIsNeon
  ? new NeonPool({
      connectionString: databaseUrl,
      max: Number(process.env.PG_POOL_MAX ?? 5),
      webSocketConstructor: globalThis.WebSocket ?? WsSocket,
    })
  : new PgPool({
      connectionString: databaseUrl,
      max: Number(process.env.PG_POOL_MAX ?? 5),
      idleTimeoutMillis: 10 * 60_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
    });

let storage = null;
function localCameraStorageRoot() {
  if (process.env.NODE_ENV === 'production') return null;
  const configured = process.env.CAMERA_LOCAL_STORAGE_DIR?.trim();
  return configured ? path.resolve(HERE, '..', configured) : null;
}

function getStorage() {
  if (storage) return storage;
  const localRoot = localCameraStorageRoot();
  if (localRoot) {
    storage = { bucket: 'local-camera', localRoot };
    return storage;
  }
  const bucket = requiredEnv('CAMERA_S3_BUCKET');
  const accessKeyId = requiredEnv('CAMERA_S3_ACCESS_KEY_ID');
  const secretAccessKey = requiredEnv('CAMERA_S3_SECRET_ACCESS_KEY');
  const endpoint = process.env.CAMERA_S3_ENDPOINT?.trim() || undefined;
  const region = process.env.CAMERA_S3_REGION?.trim() || (endpoint ? 'auto' : 'us-east-1');
  storage = {
    bucket,
    client: new S3Client({
      region,
      endpoint,
      forcePathStyle: Boolean(endpoint),
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
  return storage;
}

function localCameraObjectPath(root, key) {
  const segments = key.replaceAll('\\', '/').split('/');
  if (!segments.length || segments.some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Invalid local camera object key.');
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, ...segments);
  if (!resolved.startsWith(`${resolvedRoot}${path.sep}`)) throw new Error('Invalid local camera object key.');
  return resolved;
}

async function putObject(bucket, key, body, contentType, cacheControl) {
  if (bucket.localRoot) {
    const file = localCameraObjectPath(bucket.localRoot, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
    return;
  }
  await bucket.client.send(new PutObjectCommand({
    Bucket: bucket.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: cacheControl,
  }));
}

async function getObjectBytes(bucket, key) {
  if (bucket.localRoot) {
    try {
      return await readFile(localCameraObjectPath(bucket.localRoot, key));
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      throw error;
    }
  }
  const object = await bucket.client.send(new GetObjectCommand({ Bucket: bucket.bucket, Key: key }));
  return object.Body ? Buffer.from(await object.Body.transformToByteArray()) : null;
}

async function deleteObject(bucket, key) {
  if (bucket.localRoot) {
    try {
      await unlink(localCameraObjectPath(bucket.localRoot, key));
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    return;
  }
  await bucket.client.send(new DeleteObjectCommand({ Bucket: bucket.bucket, Key: key }));
}

function signed(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifiedClaims(value, secret) {
  if (typeof value !== 'string' || value.length > 4096) return null;
  const [encoded, signature, extra] = value.split('.');
  if (!encoded || !signature || extra || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  const expected = createHmac('sha256', secret).update(encoded).digest();
  let actual;
  try {
    actual = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function integrationClaims(ticket) {
  const claims = verifiedClaims(ticket, integrationSecret);
  const now = Math.floor(Date.now() / 1000);
  if (
    !claims ||
    claims.iss !== 'gatherly' ||
    claims.aud !== 'gatherly-camera' ||
    typeof claims.invitationId !== 'string' ||
    !claims.invitationId ||
    claims.invitationId.length > 160 ||
    typeof claims.title !== 'string' ||
    typeof claims.issuedAt !== 'number' ||
    typeof claims.expiresAt !== 'number' ||
    claims.issuedAt > now + 30 ||
    claims.expiresAt <= now ||
    claims.expiresAt - claims.issuedAt > 180 ||
    typeof claims.nonce !== 'string' ||
    !/^[A-Za-z0-9_-]{20,40}$/.test(claims.nonce)
  ) {
    return null;
  }
  return claims;
}

function cookieMap(request) {
  return Object.fromEntries(
    (request.headers.cookie ?? '')
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const index = part.indexOf('=');
        return index < 0 ? [part, ''] : [part.slice(0, index), part.slice(index + 1)];
      }),
  );
}

function cookieHeader(name, value, maxAge) {
  const secure = publicUrl.protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function guestClaims(request, eventId) {
  const token = cookieMap(request)[GUEST_COOKIE];
  const claims = verifiedClaims(token, sessionSecret);
  const now = Math.floor(Date.now() / 1000);
  if (
    !claims ||
    claims.role !== 'guest' ||
    claims.eventId !== eventId ||
    typeof claims.guestId !== 'string' ||
    !/^[a-f0-9-]{36}$/i.test(claims.guestId) ||
    claims.expiresAt <= now
  ) {
    return null;
  }
  return claims;
}

function hostClaims(request, event) {
  const token = cookieMap(request)[HOST_COOKIE];
  const claims = verifiedClaims(token, sessionSecret);
  const now = Math.floor(Date.now() / 1000);
  if (
    !claims ||
    claims.role !== 'host' ||
    claims.eventId !== event.id ||
    claims.invitationId !== event.invitation_id ||
    claims.expiresAt <= now
  ) {
    return null;
  }
  return claims;
}

function json(response, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...extraHeaders,
  });
  response.end(payload);
}

function commonHeaders() {
  return {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'self'; img-src 'self' data: https:; style-src 'self'; font-src 'self' data:; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  };
}

function html(response, status = 200) {
  const file = path.join(HERE, 'public', 'index.html');
  response.writeHead(status, {
    ...commonHeaders(),
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}

function errorPage(response, status, message) {
  const safe = escapeHtml(message);
  response.writeHead(status, {
    ...commonHeaders(),
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gatherly Moments</title><link rel="stylesheet" href="/assets/camera.css"><main class="error-card"><a class="wordmark" href="/">Gatherly <span>Moments</span></a><h1>We couldn't open that.</h1><p>${safe}</p><a class="button" href="/">Back to Gatherly Moments</a></main></html>`,
  );
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function safeSlug(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{20,32}$/.test(value);
}

function cameraUrl(event) {
  return `${publicOrigin}/e/${encodeURIComponent(event.short_code)}`;
}

async function parseJson(request, limit = MAX_JSON_BYTES) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'That upload is too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Send a valid photo upload.');
  }
}

function validateJpeg(bytes) {
  if (!bytes.length) throw new HttpError(400, 'That photo is empty.');
  if (bytes.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'Choose a photo under 6 MB.');
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    throw new HttpError(400, 'That file is not a JPEG image.');
  }
  const dimensions = jpegDimensions(bytes);
  if (
    !dimensions ||
    dimensions.width < 1 ||
    dimensions.height < 1 ||
    dimensions.width > 12_000 ||
    dimensions.height > 12_000 ||
    dimensions.width * dimensions.height > 60_000_000
  ) {
    throw new HttpError(400, 'That photo has invalid or unsupported dimensions.');
  }
  return { bytes, contentType: 'image/jpeg' };
}

function imageFromDataUrl(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'Choose a photo first.');
  const match = value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new HttpError(400, 'Choose a photo your browser can prepare as a JPEG.');
  return validateJpeg(Buffer.from(match[1], 'base64'));
}

async function readJpegUpload(request) {
  const contentType = String(request.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase();
  // Keep accepting uploads from an already-open older page during a rollout.
  if (contentType === 'application/json') {
    const body = await parseJson(request);
    return imageFromDataUrl(body?.dataUrl);
  }
  if (contentType !== 'image/jpeg') throw new HttpError(400, 'Choose a photo your browser can prepare as a JPEG.');
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_UPLOAD_BYTES) throw new HttpError(413, 'Choose a photo under 6 MB.');
    chunks.push(chunk);
  }
  return validateJpeg(Buffer.concat(chunks));
}

function jpegDimensions(bytes) {
  const startOfFrame = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd9 || marker === 0xda) return null;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) return null;
    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    if (startOfFrame.has(marker)) {
      if (segmentLength < 7) return null;
      return {
        height: bytes.readUInt16BE(offset + 3),
        width: bytes.readUInt16BE(offset + 5),
      };
    }
    offset += segmentLength;
  }
  return null;
}

async function findEvent(slug) {
  if (!safeSlug(slug) && !/^[A-Za-z0-9_-]{12}$/.test(slug ?? '')) return null;
  let { rows } = await pool.query(
    `select id, invitation_id, slug, title, starts_at, camera_opens_at,
            camera_closes_at, reveal_at, manual_hidden_at, short_code, shot_limit, status, created_at
     from camera_events where slug = $1 or short_code = $1`,
    [slug],
  );
  let event = rows[0] ?? null;
  if (!event) return null;
  if (event.status !== 'revealed' && !event.manual_hidden_at && event.reveal_at && new Date(event.reveal_at).getTime() <= Date.now()) {
    ({ rows } = await pool.query(
      `update camera_events set status = 'revealed', updated_at = now()
       where id = $1 and status in ('collecting', 'closed') and manual_hidden_at is null and reveal_at <= now()
       returning id, invitation_id, slug, title, starts_at, camera_opens_at,
                 camera_closes_at, reveal_at, manual_hidden_at, short_code, shot_limit, status, created_at`,
      [event.id],
    ));
    event = rows[0] ?? event;
  }
  return event;
}

function guestFacingStatus(event) {
  if (event.status === 'revealed' || event.status === 'closed') return event.status;
  const now = Date.now();
  if (event.camera_opens_at && new Date(event.camera_opens_at).getTime() > now) return 'scheduled';
  if (event.camera_closes_at && new Date(event.camera_closes_at).getTime() <= now) return 'closed';
  return event.status;
}

async function requireSuitePlan(event, queryable = pool) {
  const { rows } = await queryable.query(
    `select 1 as enabled
     from invitations i join users u on u.id = i.owner_id
     where i.id = $1 and u.plan = 'suite'`,
    [event.invitation_id],
  );
  if (!rows[0]) throw new HttpError(403, 'Gatherly Moments is included with the Suite plan.');
}

async function requireHost(request, event) {
  if (!hostClaims(request, event)) throw new HttpError(401, 'Open this camera from your Gatherly invitation to manage it.');
  await requireSuitePlan(event);
}

async function requireGuest(request, event) {
  const claims = guestClaims(request, event.id);
  if (!claims) throw new HttpError(401, 'Refresh the event page to start your camera.');
  return claims;
}

async function handleHandoff(request, response, url) {
  const claims = integrationClaims(url.searchParams.get('ticket'));
  if (!claims) throw new HttpError(401, 'This Gatherly link has expired. Open the camera again from your invitation.');

  const client = await pool.connect();
  let event;
  try {
    await client.query('begin');
    await requireSuitePlan({ invitation_id: claims.invitationId }, client);
    await client.query('delete from camera_handoff_nonces where expires_at < now()');
    const consumed = await client.query(
      `insert into camera_handoff_nonces (nonce, expires_at)
       values ($1, to_timestamp($2))
       on conflict (nonce) do nothing
       returning nonce`,
      [claims.nonce, claims.expiresAt],
    );
    if (!consumed.rowCount) throw new HttpError(409, 'This Gatherly link has already been used. Open the camera again from your invitation.');

    const slug = randomBytes(18).toString('base64url');
    const shortCode = randomBytes(9).toString('base64url');
    const result = await client.query(
      `insert into camera_events (id, invitation_id, slug, short_code, title, starts_at)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (invitation_id) do update
         set title = excluded.title,
             starts_at = excluded.starts_at,
             updated_at = now()
       returning id, invitation_id, slug, short_code, title, starts_at, shot_limit, status`,
      [randomUUID(), claims.invitationId, slug, shortCode, claims.title.trim().slice(0, 160), claims.startsAt],
    );
    event = result.rows[0];
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  const hostSession = signed(
    {
      role: 'host',
      eventId: event.id,
      invitationId: event.invitation_id,
      expiresAt: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
    },
    sessionSecret,
  );
  response.writeHead(303, {
    location: `/host/${encodeURIComponent(event.slug)}`,
    'set-cookie': cookieHeader(HOST_COOKIE, hostSession, 60 * 60 * 12),
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    ...commonHeaders(),
  });
  response.end();
}

async function publicEvent(request, response, event) {
  await requireSuitePlan(event);
  const guest = await requireGuest(request, event);
  const rules = await cameraContentRules(event, guest);
  const status = guestFacingStatus(event);
  const { rows: countRows } = await pool.query(
    'select shots_used from camera_guests where event_id = $1 and guest_id = $2',
    [event.id, guest.guestId],
  );
  const shotsUsed = countRows[0]?.shots_used ?? 0;
  const photos = status === 'revealed'
    ? (await pool.query(
        `select id, captured_at from camera_photos
         where event_id = $1 and removed_at is null
           and not exists (select 1 from moderation_reports mr where mr.target_type = 'moment'
             and mr.target_id = camera_photos.id::text and mr.status = 'actioned')
           and not exists (select 1 from moderation_blocks b where b.blocker_key = $2
             and b.subject_key = 'moment:' || $3 || ':' || camera_photos.guest_id::text)
         order by captured_at desc`,
        [event.id, 'moment:' + event.invitation_id + ':' + guest.guestId, event.invitation_id],
      )).rows.map((photo) => ({ id: photo.id, capturedAt: photo.captured_at, url: `/media/${photo.id}` }))
    : [];
  const teasers = status !== 'revealed'
    ? (await pool.query(
        `select id, captured_at from camera_photos
         where event_id = $1 and removed_at is null and teaser_object_key is not null
           and not exists (select 1 from moderation_reports mr where mr.target_type = 'moment'
             and mr.target_id = camera_photos.id::text and mr.status = 'actioned')
           and not exists (select 1 from moderation_blocks b where b.blocker_key = $2
             and b.subject_key = 'moment:' || $3 || ':' || camera_photos.guest_id::text)
         order by captured_at desc limit 40`,
        [event.id, 'moment:' + event.invitation_id + ':' + guest.guestId, event.invitation_id],
      )).rows.map((photo) => ({ id: photo.id, capturedAt: photo.captured_at, url: `/teaser/${photo.id}` }))
    : [];
  json(response, 200, {
    event: { title: event.title, startsAt: event.starts_at, opensAt: event.camera_opens_at, closesAt: event.camera_closes_at, revealAt: event.manual_hidden_at ? null : event.reveal_at, status },
    shotLimit: event.shot_limit,
    shotsUsed,
    remaining: Math.max(0, event.shot_limit - shotsUsed),
    photos,
    teasers,
    contentRules: { version: CONTENT_RULES_VERSION, accepted: rules, termsUrl: new URL('/terms', gatherlyUrl).href },
  });
}

async function cameraContentRules(event, guest) {
  const actor = 'moment:' + event.invitation_id + ':' + guest.guestId;
  const { rowCount } = await pool.query('select 1 from content_rule_acceptances where actor_key=$1 and version=$2',
    [actor, CONTENT_RULES_VERSION]);
  return Boolean(rowCount);
}

async function acceptCameraContentRules(request, response, event) {
  const guest = await requireGuest(request, event);
  await requireSuitePlan(event);
  if (request.headers.origin !== publicOrigin || !request.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(403, 'Invalid request origin.');
  }
  const body = await parseJson(request, 1024);
  if (body.accepted !== true || body.version !== CONTENT_RULES_VERSION) {
    throw new HttpError(400, 'Accept the current content rules.');
  }
  await pool.query(`insert into content_rule_acceptances (actor_key, version) values ($1,$2)
    on conflict (actor_key, version) do nothing`, ['moment:' + event.invitation_id + ':' + guest.guestId, CONTENT_RULES_VERSION]);
  return json(response, 200, { accepted: true });
}

async function guestModeration(request, response, event) {
  const guest = await requireGuest(request, event);
  await requireSuitePlan(event);
  const actor = 'moment:' + event.invitation_id + ':' + guest.guestId;
  if (request.method === 'GET') {
    const { rows } = await pool.query(
      'select id, label from moderation_blocks where blocker_key=$1 order by created_at desc limit 500', [actor],
    );
    return json(response, 200, { blocks: rows });
  }
  if (request.headers.origin !== publicOrigin || !request.headers['content-type']?.startsWith('application/json')) {
    throw new HttpError(403, 'Invalid request origin.');
  }
  const body = await parseJson(request, 4096);
  if (body.action === 'unblock' && typeof body.blockId === 'string' && /^[a-f0-9-]{36}$/i.test(body.blockId)) {
    await pool.query('delete from moderation_blocks where id=$1 and blocker_key=$2', [body.blockId, actor]);
    return json(response, 200, { ok: true });
  }
  if (!['report', 'block'].includes(body.action) || typeof body.photoId !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.photoId)) {
    throw new HttpError(400, 'Invalid moderation action.');
  }
  const reasons = ['spam', 'harassment', 'sexual', 'privacy', 'other'];
  const details = typeof body.details === 'string' ? body.details.trim() : '';
  if (body.action === 'report' && (!reasons.includes(body.reason) || details.length > 1000)) {
    throw new HttpError(400, 'Choose a reason and keep details under 1,000 characters.');
  }
  const { rows: [photo] } = await pool.query(
    `select p.guest_id from camera_photos p where p.id=$1 and p.event_id=$2 and p.removed_at is null`,
    [body.photoId, event.id],
  );
  if (!photo || guestFacingStatus(event) !== 'revealed' || photo.guest_id === guest.guestId) {
    throw new HttpError(404, 'Photo not available.');
  }
  const subject = 'moment:' + event.invitation_id + ':' + photo.guest_id;
  if (body.action === 'report') {
    const { rows: [count] } = await pool.query(
      "select count(*)::int as n from moderation_reports where reporter_key=$1 and created_at > now() - interval '10 minutes'", [actor],
    );
    if (count.n >= 30) throw new HttpError(429, 'Please try again later.');
    await pool.query(
      `insert into moderation_reports (id, reporter_key, subject_key, target_type, invitation_id, target_id, reason, details)
       values ($1,$2,$3,'moment',$4,$5,$6,$7)
       on conflict (reporter_key, target_type, invitation_id, target_id) do nothing`,
      [randomUUID(), actor, subject, event.invitation_id, body.photoId, body.reason, details],
    );
  } else {
    await pool.query(
      `insert into moderation_blocks (id, blocker_key, subject_key, label) values ($1,$2,$3,'Photo contributor')
       on conflict (blocker_key, subject_key) do nothing`, [randomUUID(), actor, subject],
    );
  }
  return json(response, 200, { ok: true });
}

async function hostEvent(request, response, event) {
  await requireHost(request, event);
  const [photosResult, statsResult, invitationResult] = await Promise.all([
    pool.query(
      `select id, guest_id, captured_at, removed_at
       from camera_photos where event_id = $1 and removed_at is null
       order by captured_at desc`,
      [event.id],
    ),
    pool.query(
      `select count(*)::int as photos,
              count(distinct guest_id)::int as guests
       from camera_photos where event_id = $1 and removed_at is null`,
      [event.id],
    ),
    pool.query(
      `select design_slug,
              document->'card' as invitation_card,
              document->'card'->>'background' as card_background,
              document->'card'->>'ink' as card_ink,
              document->'card'->>'accent' as card_accent,
              document->'event'->>'title' as event_title,
              document->'event'->>'occasion' as occasion
       from invitations where id = $1`,
      [event.invitation_id],
    ),
  ]);
  const invitation = invitationResult.rows[0] ?? {};
  const invitationCard = invitation.invitation_card ?? {};
  const safeColor = (value, fallback) => /^#[\da-f]{6}$/i.test(value ?? '') ? value : fallback;
  const safeImageUrl = (value) => {
    try {
      const imageUrl = new URL(value);
      return imageUrl.protocol === 'https:' && !imageUrl.username && !imageUrl.password ? imageUrl.href : '';
    } catch { return ''; }
  };
  json(response, 200, {
    event: {
      title: event.title,
      startsAt: event.starts_at,
      opensAt: event.camera_opens_at,
      closesAt: event.camera_closes_at,
      revealAt: event.reveal_at,
      manualRevealPaused: Boolean(event.manual_hidden_at),
      status: guestFacingStatus(event),
      shotLimit: event.shot_limit,
      slug: event.slug,
      returnUrl: new URL(`/app/i/${encodeURIComponent(event.invitation_id)}`, gatherlyUrl).toString(),
    },
    poster: {
      design: String(invitation.design_slug ?? '').replace(/[^a-z0-9-]/gi, ''),
      eventTitle: invitation.event_title || event.title,
      occasion: invitation.occasion || '',
      background: safeColor(invitation.card_background, '#f5f2e9'),
      ink: safeColor(invitation.card_ink, '#17261f'),
      accent: safeColor(invitation.card_accent, '#b47750'),
      card: {
        motif: /^[a-z-]{1,24}$/i.test(invitationCard.motif ?? '') ? invitationCard.motif : '',
        borderColor: safeColor(invitationCard.borderColor, safeColor(invitation.card_accent, '#b47750')),
        photo: safeImageUrl(invitationCard.photo),
        photoOpacity: Number.isFinite(Number(invitationCard.photoOpacity)) ? Math.min(1, Math.max(0, Number(invitationCard.photoOpacity))) : 0.42,
      },
    },
      guestUrl: cameraUrl(event),
    stats: statsResult.rows[0],
    photos: photosResult.rows.map((photo) => ({
      id: photo.id,
      guestId: photo.guest_id.slice(0, 8),
      capturedAt: photo.captured_at,
      url: `/media/${photo.id}`,
    })),
  });
}

async function uploadPhoto(request, response, event) {
  const finish = beginUpload(request, event.id);
  try {
    return await saveUploadedPhoto(request, response, event);
  } finally {
    finish();
  }
}

async function saveUploadedPhoto(request, response, event) {
  await requireSuitePlan(event);
  const guest = await requireGuest(request, event);
  if (!await cameraContentRules(event, guest)) throw new HttpError(403, 'Accept the content rules before sharing photos.');
  const capturedAtHeader = request.headers['x-captured-at'];
  const capturedAt = capturedAtHeader ? new Date(capturedAtHeader) : new Date();
  if (Number.isNaN(capturedAt.getTime()) || capturedAt.getTime() > Date.now() + 5 * 60_000) {
    throw new HttpError(400, 'This photo has an invalid capture time.');
  }
  if (event.camera_opens_at && capturedAt.getTime() < new Date(event.camera_opens_at).getTime()) {
    throw new HttpError(409, 'This event camera is not open yet.');
  }
  if (event.camera_closes_at && capturedAt.getTime() > new Date(event.camera_closes_at).getTime()) {
    throw new HttpError(409, 'This photo was taken after the event camera closed.');
  }
  if (event.camera_closes_at && Date.now() > new Date(event.camera_closes_at).getTime() + 48 * 60 * 60_000) {
    throw new HttpError(409, 'The upload window for this event has ended.');
  }
  const requestedId = request.headers['x-upload-id'];
  if (requestedId !== undefined && (typeof requestedId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestedId))) {
    throw new HttpError(400, 'This photo upload has an invalid identifier.');
  }
  const photoId = requestedId || randomUUID();
  if (requestedId) {
    const existingPhoto = await pool.query(
      'select id from camera_photos where id = $1 and event_id = $2 and guest_id = $3',
      [photoId, event.id, guest.guestId],
    );
    if (existingPhoto.rows[0]) {
      const usage = await pool.query(
        'select shots_used from camera_guests where event_id = $1 and guest_id = $2',
        [event.id, guest.guestId],
      );
      const shotsUsed = usage.rows[0]?.shots_used ?? 0;
      return json(response, 201, { saved: true, shotsUsed, remaining: Math.max(0, event.shot_limit - shotsUsed) });
    }
  }
  if (event.status !== 'collecting') throw new HttpError(409, 'This camera is no longer taking photos.');
  if (event.camera_opens_at && Date.now() < new Date(event.camera_opens_at).getTime()) throw new HttpError(409, 'This event camera is not open yet.');
  if (event.reveal_at && Date.now() >= new Date(event.reveal_at).getTime()) throw new HttpError(409, 'The event album has already been revealed.');
  // Reject exhausted allowances before reading or storing an image. The locked
  // checks below remain authoritative when uploads arrive concurrently.
  const usage = await pool.query(
    'select shots_used from camera_guests where event_id = $1 and guest_id = $2',
    [event.id, guest.guestId],
  );
  if ((usage.rows[0]?.shots_used ?? 0) >= event.shot_limit) {
    throw new HttpError(409, 'You have used all your shots for this event.');
  }
  const { bytes, contentType } = await readJpegUpload(request);
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[contentType];
  const objectKey = `camera/${event.id}/${Date.now().toString(36)}-${randomBytes(12).toString('hex')}.${extension}`;
  // Storage may be slow. Write the uniquely named object before taking any
  // database locks, then recheck event state and quotas inside the transaction.
  const bucket = getStorage();
  let client;
  let committed = false;
  let commitStarted = false;
  let shotLimit = event.shot_limit;
  let shotsUsed = 0;
  try {
    await putObject(bucket, objectKey, bytes, contentType, 'private, no-store');
    client = await pool.connect();
    await client.query('begin');
    const eventState = await client.query(
      'select status, shot_limit, camera_opens_at, camera_closes_at, reveal_at from camera_events where id = $1 for update',
      [event.id],
    );
    const lockedEvent = eventState.rows[0];
    const now = Date.now();
    if (!lockedEvent || lockedEvent.status !== 'collecting' || (lockedEvent.camera_opens_at && (now < new Date(lockedEvent.camera_opens_at).getTime() || new Date(lockedEvent.camera_opens_at).getTime() > capturedAt.getTime())) || (lockedEvent.camera_closes_at && new Date(lockedEvent.camera_closes_at).getTime() < capturedAt.getTime()) || (lockedEvent.camera_closes_at && now > new Date(lockedEvent.camera_closes_at).getTime() + 48 * 60 * 60_000) || (lockedEvent.reveal_at && new Date(lockedEvent.reveal_at).getTime() <= now)) {
      throw new HttpError(409, 'This camera is no longer taking photos.');
    }
    shotLimit = eventState.rows[0].shot_limit;
    await client.query(
      `insert into camera_guests (event_id, guest_id)
       values ($1, $2) on conflict (event_id, guest_id) do nothing`,
      [event.id, guest.guestId],
    );
    const { rows } = await client.query(
      'select shots_used from camera_guests where event_id = $1 and guest_id = $2 for update',
      [event.id, guest.guestId],
    );
    const duplicate = await client.query(
      'select id from camera_photos where id = $1 and event_id = $2 and guest_id = $3',
      [photoId, event.id, guest.guestId],
    );
    if (duplicate.rows[0]) {
      shotsUsed = rows[0].shots_used;
      commitStarted = true;
      await client.query('commit');
      committed = true;
      // This request's object was never referenced by the existing photo.
      await deleteObject(bucket, objectKey).catch((error) => console.error('camera duplicate cleanup failed:', error));
      return json(response, 201, { saved: true, shotsUsed, remaining: Math.max(0, shotLimit - shotsUsed) });
    }
    if (rows[0].shots_used >= shotLimit) {
      throw new HttpError(409, 'You have used all your shots for this event.');
    }
    shotsUsed = rows[0].shots_used + 1;
    const photoCount = await client.query(
      'select count(*)::int as count from (select 1 from camera_photos where event_id = $1 limit $2) as bounded_photos',
      [event.id, MAX_EVENT_PHOTOS],
    );
    if (photoCount.rows[0].count >= MAX_EVENT_PHOTOS) {
      throw new HttpError(409, 'This event has reached its photo storage limit.');
    }
    await client.query(
      `insert into camera_photos (id, event_id, guest_id, object_key, content_type, byte_size, captured_at)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [photoId, event.id, guest.guestId, objectKey, contentType, bytes.length, capturedAt],
    );
    await client.query(
      'update camera_guests set shots_used = shots_used + 1 where event_id = $1 and guest_id = $2',
      [event.id, guest.guestId],
    );
    commitStarted = true;
    await client.query('commit');
    committed = true;
  } catch (error) {
    if (client) await client.query('rollback').catch(() => undefined);
    // A failed COMMIT can have an unknown outcome. Never delete an object
    // that may already be referenced by a committed photo.
    if (!committed && !commitStarted) {
      try {
        await deleteObject(bucket, objectKey);
      } catch (cleanupError) {
        console.error('camera upload cleanup failed:', cleanupError);
      }
    }
    throw error;
  } finally {
    client?.release();
  }

  json(response, 201, {
    saved: true,
    shotsUsed,
    remaining: Math.max(0, shotLimit - shotsUsed),
  });
}

async function uploadPhotoTeaser(request, response, event, photoId) {
  await requireSuitePlan(event);
  const guest = await requireGuest(request, event);
  if (event.status === 'revealed' || (event.reveal_at && new Date(event.reveal_at).getTime() <= Date.now())) {
    throw new HttpError(409, 'The album has already been revealed.');
  }
  const { bytes } = await readJpegUpload(request);
  const dimensions = jpegDimensions(bytes);
  if (!dimensions || dimensions.width > 64 || dimensions.height > 64) {
    throw new HttpError(400, 'The blurred album preview must be a tiny image.');
  }
  const { rows } = await pool.query(
    `select p.id, p.teaser_object_key
     from camera_photos p join camera_events e on e.id = p.event_id
     where p.id = $1 and p.event_id = $2 and p.guest_id = $3
       and p.removed_at is null and e.status <> 'revealed'
       and (e.reveal_at is null or e.reveal_at > now())`,
    [photoId, event.id, guest.guestId],
  );
  if (!rows[0]) throw new HttpError(404, 'Photo not found.');
  const objectKey = `camera/${event.id}/teasers/${photoId}.jpg`;
  const bucket = getStorage();
  await putObject(bucket, objectKey, bytes, 'image/jpeg', 'private, no-store');
  await pool.query('update camera_photos set teaser_object_key = $1 where id = $2', [objectKey, photoId]);
  json(response, 201, { saved: true });
}

async function servePhotoTeaser(request, response, photoId) {
  if (!/^[a-f0-9-]{36}$/i.test(photoId)) throw new HttpError(404, 'Photo not found.');
  const { rows } = await pool.query(
    `select p.teaser_object_key, p.guest_id, e.id as event_id, e.invitation_id
     from camera_photos p join camera_events e on e.id = p.event_id
     where p.id = $1 and p.removed_at is null and p.teaser_object_key is not null
       and not exists (select 1 from moderation_reports mr where mr.target_type = 'moment'
         and mr.target_id = p.id::text and mr.status = 'actioned')
       and e.status <> 'revealed' and (e.reveal_at is null or e.reveal_at > now())`,
    [photoId],
  );
  const photo = rows[0];
  if (!photo) throw new HttpError(404, 'Photo not found.');
  await requireSuitePlan({ id: photo.event_id, invitation_id: photo.invitation_id });
  const guest = await requireGuest(request, { id: photo.event_id });
  const blocked = await pool.query('select 1 from moderation_blocks where blocker_key=$1 and subject_key=$2',
    ['moment:' + photo.invitation_id + ':' + guest.guestId, 'moment:' + photo.invitation_id + ':' + photo.guest_id]);
  if (blocked.rowCount) throw new HttpError(404, 'Photo not found.');
  const bucket = getStorage();
  const bytes = await getObjectBytes(bucket, photo.teaser_object_key);
  if (!bytes) throw new HttpError(404, 'Photo not found.');
  response.writeHead(200, {
    ...commonHeaders(),
    'content-type': 'image/jpeg',
    'content-length': bytes.byteLength,
    'cache-control': 'private, no-store',
    'cross-origin-resource-policy': 'same-origin',
  });
  response.end(Buffer.from(bytes));
}

async function updateEventSettings(request, response, event) {
  await requireHost(request, event);
  if (event.status === 'revealed') throw new HttpError(409, 'The album has already been revealed.');
  const body = await parseJson(request);
  const dateValue = (value, label) => {
    if (value === null || value === '') return null;
    if (typeof value !== 'string') throw new HttpError(400, `Choose a valid ${label}.`);
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new HttpError(400, `Choose a valid ${label}.`);
    return date;
  };
  let opensAt = dateValue(body.opensAt, 'camera opening time');
  let closesAt = dateValue(body.closesAt, 'camera closing time');
  let revealAt = dateValue(body.revealAt, 'album reveal time');
  const allSet = opensAt && closesAt && revealAt;
  const allClear = !opensAt && !closesAt && !revealAt;
  if (!allSet && !allClear) throw new HttpError(400, 'Set all three times, or clear all three to use manual controls.');
  if (allSet && !(opensAt < closesAt && closesAt < revealAt)) {
    throw new HttpError(400, 'Set the opening time before closing, and closing before the reveal.');
  }
  const oldOpeningTime = event.camera_opens_at ? new Date(event.camera_opens_at).getTime() : null;
  const openingHasPassed = oldOpeningTime !== null && Date.now() >= oldOpeningTime;
  if (openingHasPassed) {
    const oldClosingTime = new Date(event.camera_closes_at).getTime();
    if (!allClear && (!allSet || Math.floor(opensAt.getTime() / 60_000) !== Math.floor(oldOpeningTime / 60_000) || Math.floor(closesAt.getTime() / 60_000) !== Math.floor(oldClosingTime / 60_000))) {
      throw new HttpError(409, 'After the camera opens, its opening and closing times are fixed. You can still move the reveal later.');
    }
    opensAt = new Date(event.camera_opens_at);
    closesAt = new Date(event.camera_closes_at);
    if (allClear) revealAt = null;
  }
  if (event.status === 'closed' && !event.camera_opens_at && allSet) {
    throw new HttpError(409, 'This camera was closed manually, so a schedule cannot be added.');
  }
  if (allSet && !(opensAt < closesAt && closesAt < revealAt)) {
    throw new HttpError(400, 'The album reveal must be later than the camera closing time.');
  }
  if (allSet && opensAt.getTime() < Date.now() - 60_000 && opensAt.getTime() !== oldOpeningTime) {
    throw new HttpError(400, 'Choose a future camera opening time.');
  }
  await pool.query(
    `update camera_events
     set camera_opens_at = $2, camera_closes_at = $3, reveal_at = $4, manual_hidden_at = null, updated_at = now()
     where id = $1`,
    [event.id, opensAt, closesAt, revealAt],
  );
  json(response, 200, { opensAt, closesAt, revealAt });
}

async function updateShotLimit(request, response, event) {
  await requireHost(request, event);
  if (!['collecting', 'scheduled'].includes(guestFacingStatus(event))) throw new HttpError(409, 'The shot limit can only change before the camera closes.');
  const body = await parseJson(request);
  const limit = Number(body.shotLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    throw new HttpError(400, 'Choose between 1 and 20 shots per guest.');
  }
  const { rows } = await pool.query(
    'update camera_events set shot_limit = $2, updated_at = now() where id = $1 and status = $3 returning shot_limit',
    [event.id, limit, 'collecting'],
  );
  if (!rows[0]) throw new HttpError(409, 'The camera has already closed.');
  json(response, 200, { shotLimit: rows[0].shot_limit });
}

async function closeCamera(request, response, event) {
  await requireHost(request, event);
  if (event.status === 'revealed') throw new HttpError(409, 'The album has already been revealed.');
  await pool.query(
    `update camera_events set status = 'closed', updated_at = now()
     where id = $1 and status = 'collecting'`,
    [event.id],
  );
  json(response, 200, { status: 'closed' });
}

async function revealAlbum(request, response, event) {
  await requireHost(request, event);
  await pool.query(
    `update camera_events set status = 'revealed', manual_hidden_at = null, updated_at = now()
     where id = $1 and status in ('collecting', 'closed')`,
    [event.id],
  );
  json(response, 200, { status: 'revealed' });
}

async function unrevealAlbum(request, response, event) {
  await requireHost(request, event);
  const { rows } = await pool.query(
    `update camera_events set status = 'closed', manual_hidden_at = now(), updated_at = now()
     where id = $1 and status = 'revealed' returning id`,
    [event.id],
  );
  if (!rows[0]) throw new HttpError(409, 'The album is already hidden.');
  json(response, 200, { status: 'closed' });
}

async function removePhoto(request, response, photoId) {
  if (!/^[a-f0-9-]{36}$/i.test(photoId)) throw new HttpError(404, 'Photo not found.');
  const client = await pool.connect();
  let objectKeys = [];
  try {
    await client.query('begin');
    await client.query(
      `update camera_events set status = 'revealed', updated_at = now()
       where id = (select event_id from camera_photos where id = $1)
         and status in ('collecting', 'closed') and manual_hidden_at is null and reveal_at <= now()`,
      [photoId],
    );
    const { rows } = await client.query(
      `select p.id, p.event_id, p.object_key, p.teaser_object_key, e.invitation_id, e.status
       from camera_photos p join camera_events e on e.id = p.event_id
       where p.id = $1 and p.removed_at is null
       for update of p, e`,
      [photoId],
    );
    const photo = rows[0];
    if (!photo) throw new HttpError(404, 'Photo not found.');
    await requireHost(request, { id: photo.event_id, invitation_id: photo.invitation_id });
    if (photo.status === 'revealed') {
      throw new HttpError(409, 'Photos cannot be removed after the album is revealed.');
    }
    objectKeys = [photo.object_key, photo.teaser_object_key].filter(Boolean);
    await client.query(
      'update camera_photos set removed_at = now(), object_key = null, teaser_object_key = null where id = $1',
      [photoId],
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (objectKeys.length) {
    try {
      const bucket = getStorage();
      for (const objectKey of objectKeys) {
        await deleteObject(bucket, objectKey);
      }
    } catch (error) {
      console.error('camera photo storage cleanup failed:', error);
      throw new HttpError(502, 'The photo is hidden, but storage cleanup failed. The scheduled image sweep will retry.');
    }
  }
  json(response, 200, { removed: true });
}

async function servePhoto(request, response, photoId, download = false) {
  if (!/^[a-f0-9-]{36}$/i.test(photoId)) throw new HttpError(404, 'Photo not found.');
  const { rows } = await pool.query(
    `select p.object_key, p.content_type, p.byte_size, p.event_id, p.removed_at, p.guest_id,
            e.invitation_id, e.status, e.reveal_at, e.manual_hidden_at
     from camera_photos p join camera_events e on e.id = p.event_id
     where p.id = $1 and not exists (select 1 from moderation_reports mr
       where mr.target_type = 'moment' and mr.target_id = p.id::text and mr.status = 'actioned')`,
    [photoId],
  );
  const photo = rows[0];
  if (!photo || photo.removed_at || !photo.object_key) throw new HttpError(404, 'Photo not found.');
  if (photo.status !== 'revealed' && !photo.manual_hidden_at && photo.reveal_at && new Date(photo.reveal_at).getTime() <= Date.now()) {
    await pool.query(
      `update camera_events set status = 'revealed', updated_at = now()
       where id = $1 and status in ('collecting', 'closed') and manual_hidden_at is null and reveal_at <= now()`,
      [photo.event_id],
    );
    photo.status = 'revealed';
  }
  const event = { id: photo.event_id, invitation_id: photo.invitation_id };
  await requireSuitePlan(event);
  const authorizedHost = Boolean(hostClaims(request, event));
  if (!authorizedHost && photo.status !== 'revealed') throw new HttpError(404, 'Photo not found.');
  if (!authorizedHost) {
    const guest = await requireGuest(request, event);
    const { rowCount } = await pool.query(
      'select 1 from moderation_blocks where blocker_key=$1 and subject_key=$2',
      ['moment:' + photo.invitation_id + ':' + guest.guestId, 'moment:' + photo.invitation_id + ':' + photo.guest_id],
    );
    if (rowCount) throw new HttpError(404, 'Photo not found.');
  }

  const bucket = getStorage();
  const bytes = await getObjectBytes(bucket, photo.object_key);
  if (!bytes) throw new HttpError(404, 'Photo not found.');
  response.writeHead(200, {
    ...commonHeaders(),
    'content-type': photo.content_type,
    'content-length': bytes.byteLength,
    ...(download ? { 'content-disposition': `attachment; filename="gatherly-moments-${photoId}.jpg"` } : {}),
    // Album visibility can be revoked by the host. Never let a browser or
    // shared proxy keep serving a previously revealed photo after it is hidden.
    'cache-control': 'private, no-store',
    'cross-origin-resource-policy': 'same-origin',
  });
  response.end(Buffer.from(bytes));
}

async function hostPosterThemeStyles(request, response, event, url) {
  await requireHost(request, event);
  const { rows } = await pool.query(
    `select document->'card' as invitation_card,
            document->'card'->>'background' as card_background,
            document->'card'->>'ink' as card_ink,
            document->'card'->>'accent' as card_accent
     from invitations where id = $1`,
    [event.invitation_id],
  );
  const invitation = rows[0] ?? {};
  const safeColor = (value, fallback) => /^#[\da-f]{6}$/i.test(value ?? '') ? value : fallback;
  const background = safeColor(invitation.card_background, '#f5f2e9');
  const ink = safeColor(invitation.card_ink, '#17261f');
  const accent = safeColor(invitation.card_accent, '#b47750');
  const card = invitation.invitation_card ?? {};
  const sizes = { a4: '210mm 297mm', letter: '8.5in 11in', '5x7': '5in 7in' };
  const layout = url.searchParams.get('layout') === 'cards' ? 'cards' : 'poster';
  const size = layout === 'cards' ? '210mm 297mm' : sizes[url.searchParams.get('size')] ?? sizes.a4;
  const motif = /^[a-z-]{1,24}$/i.test(card.motif ?? '') ? card.motif : '';
  const borderColor = safeColor(card.borderColor, accent);
  const photoOpacity = Number.isFinite(Number(card.photoOpacity)) ? Math.min(1, Math.max(0, Number(card.photoOpacity))) : 0.42;
  const css = `@page { size: ${size}; margin: 0; }
.poster-preview.use-card-design { --poster-paper: ${background}; --poster-ink: ${ink}; --poster-accent: ${accent}; --poster-border: ${borderColor}; }
.poster-preview.use-card-design .poster-background-art { --card-art-ink: ${ink}; --card-art-accent: ${accent}; box-shadow: inset 0 0 0 1px ${borderColor}; }
.poster-preview.use-card-design .poster-background-photo { opacity: ${photoOpacity}; }
.poster-preview.use-card-design .poster-inner { background: ${background}; }
${motif ? `.poster-preview.use-card-design .poster-background-art[data-motif="${motif}"] { --card-art-ink: ${ink}; --card-art-accent: ${accent}; }` : ''}`;
  response.writeHead(200, {
    ...commonHeaders(),
    'content-type': 'text/css; charset=utf-8',
    'content-length': Buffer.byteLength(css),
    'cache-control': 'private, no-store',
  });
  response.end(css);
}

async function serveStatic(response, asset) {
  const allowed = new Map([
    ['camera.js', ['text/javascript; charset=utf-8', 'camera.js']],
    ['camera.css', ['text/css; charset=utf-8', 'camera.css']],
    ['favicon.svg', ['image/svg+xml; charset=utf-8', 'favicon.svg']],
  ]);
  const resource = allowed.get(asset);
  if (!resource) throw new HttpError(404, 'Not found.');
  const body = await readFile(path.join(HERE, 'public', resource[1]));
  response.writeHead(200, {
    ...commonHeaders(),
    'content-type': resource[0],
    'cache-control': 'public, max-age=300',
  });
  response.end(body);
}

async function handle(request, response) {
  const url = new URL(request.url, publicOrigin);
  const method = request.method ?? 'GET';
  const pathname = url.pathname;
  if (method === 'GET' && pathname === '/healthz') {
    const { rows } = await pool.query(
      `select to_regclass('camera_events') is not null
          and to_regclass('camera_photos') is not null as schema_ready`,
    );
    if (!rows[0]?.schema_ready) {
      return json(response, 503, { status: 'degraded', database: 'up', schema: 'pending' });
    }
    return json(response, 200, { status: 'ok', database: 'up' });
  }
  if (method === 'GET' && (pathname === '/' || /^\/(e|event|host)\/[A-Za-z0-9_-]+$/.test(pathname))) {
    if (pathname.startsWith('/event/') || pathname.startsWith('/e/')) {
      const slug = pathname.slice(pathname.startsWith('/e/') ? '/e/'.length : '/event/'.length);
      const event = await findEvent(slug);
      if (!event) throw new HttpError(404, 'That event camera could not be found.');
      const guest = guestClaims(request, event.id);
      if (!guest) {
        const claims = {
          role: 'guest',
          eventId: event.id,
          guestId: randomUUID(),
          expiresAt: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
        };
        response.setHeader('set-cookie', cookieHeader(GUEST_COOKIE, signed(claims, sessionSecret), 60 * 60 * 24 * 30));
      }
    }
    return html(response);
  }
  if (method === 'GET' && pathname === '/handoff') return handleHandoff(request, response, url);
  if (method === 'GET' && pathname === '/favicon.ico') return serveStatic(response, 'favicon.svg');
  if (method === 'GET' && pathname.startsWith('/assets/')) {
    return serveStatic(response, pathname.slice('/assets/'.length));
  }
  if (method === 'GET' && pathname.startsWith('/media/')) {
    return servePhoto(request, response, pathname.slice('/media/'.length), url.searchParams.get('download') === '1');
  }
  if (method === 'GET' && pathname.startsWith('/teaser/')) {
    return servePhotoTeaser(request, response, pathname.slice('/teaser/'.length));
  }

  const publicMatch = pathname.match(/^\/api\/events\/([A-Za-z0-9_-]{12,32})$/);
  if (method === 'GET' && publicMatch) {
    const event = await findEvent(publicMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return publicEvent(request, response, event);
  }
  const moderationMatch = pathname.match(/^\/api\/events\/([A-Za-z0-9_-]{12,32})\/moderation$/);
  if (['GET', 'POST'].includes(method) && moderationMatch) {
    const event = await findEvent(moderationMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return guestModeration(request, response, event);
  }
  const rulesMatch = pathname.match(/^\/api\/events\/([A-Za-z0-9_-]{12,32})\/content-rules$/);
  if (method === 'POST' && rulesMatch) {
    const event = await findEvent(rulesMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return acceptCameraContentRules(request, response, event);
  }
  const uploadMatch = pathname.match(/^\/api\/events\/([A-Za-z0-9_-]{12,32})\/photos$/);
  if (method === 'POST' && uploadMatch) {
    const event = await findEvent(uploadMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return uploadPhoto(request, response, event);
  }
  const teaserMatch = pathname.match(/^\/api\/events\/([A-Za-z0-9_-]{12,32})\/photos\/([a-f0-9-]{36})\/teaser$/i);
  if (method === 'POST' && teaserMatch) {
    const event = await findEvent(teaserMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return uploadPhotoTeaser(request, response, event, teaserMatch[2]);
  }
  const hostEventMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})$/);
  if (hostEventMatch) {
    const event = await findEvent(hostEventMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    if (method === 'GET') return hostEvent(request, response, event);
    if (method === 'PATCH') return updateShotLimit(request, response, event);
  }
  const posterThemeMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})\/poster-theme\.css$/);
  if (method === 'GET' && posterThemeMatch) {
    const event = await findEvent(posterThemeMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return hostPosterThemeStyles(request, response, event, url);
  }
  const settingsMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})\/settings$/);
  if (method === 'PATCH' && settingsMatch) {
    const event = await findEvent(settingsMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return updateEventSettings(request, response, event);
  }
  const closeMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})\/close$/);
  if (method === 'POST' && closeMatch) {
    const event = await findEvent(closeMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return closeCamera(request, response, event);
  }
  const revealMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})\/reveal$/);
  if (method === 'POST' && revealMatch) {
    const event = await findEvent(revealMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return revealAlbum(request, response, event);
  }
  const unrevealMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})\/unreveal$/);
  if (method === 'POST' && unrevealMatch) {
    const event = await findEvent(unrevealMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return unrevealAlbum(request, response, event);
  }
  const qrMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})\/qr\.svg$/);
  if (method === 'GET' && qrMatch) {
    const event = await findEvent(qrMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    await requireHost(request, event);
    const svg = await QRCode.toString(cameraUrl(event), {
      type: 'svg',
      margin: 2,
      width: 360,
      errorCorrectionLevel: 'M',
      color: { dark: '#17261f', light: '#ffffff' },
    });
    response.writeHead(200, {
      ...commonHeaders(),
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'private, no-store',
    });
    return response.end(svg);
  }
  const removeMatch = pathname.match(/^\/api\/host\/photos\/([a-f0-9-]{36})$/i);
  if (method === 'DELETE' && removeMatch) return removePhoto(request, response, removeMatch[1]);
  if (method !== 'GET' && method !== 'HEAD') throw new HttpError(405, 'That action is not available.');
  throw new HttpError(404, 'Not found.');
}

const server = http.createServer((request, response) => {
  void handle(request, response).catch((error) => {
    if (response.headersSent) {
      console.error('camera response failed after headers:', error);
      response.destroy();
      return;
    }
    if (error instanceof HttpError) {
      return json(response, error.status, { error: error.message });
    }
    console.error('camera request failed:', error);
    return json(response, 500, { error: 'The camera service could not complete that request.' });
  });
});

const parsePort = (value) => {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535 ? parsed : null;
};
const cameraPort = parsePort(process.env.CAMERA_PORT);
const assignedPort = parsePort(process.env.PORT);
if (process.env.CAMERA_PORT?.trim() && cameraPort === null) {
  console.warn('Ignoring non-numeric CAMERA_PORT; using the app server assigned port or default.');
}
if (process.env.PORT?.trim() && assignedPort === null) {
  console.warn('Ignoring non-numeric PORT; using CAMERA_PORT or the default.');
}
const port = cameraPort ?? assignedPort ?? 3220;
server.listen(port, process.env.CAMERA_HOST ?? '127.0.0.1', () => {
  console.log(`Gatherly Moments listening on ${process.env.CAMERA_HOST ?? '127.0.0.1'}:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      void pool.end().then(() => process.exit(0)).catch((error) => {
        console.error('camera service shutdown failed:', error);
        process.exit(1);
      });
    });
  });
}
