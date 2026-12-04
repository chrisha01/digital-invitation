import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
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
const GUEST_COOKIE = 'gatherly_camera_guest';
const HOST_COOKIE = 'gatherly_camera_host';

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
function getStorage() {
  if (storage) return storage;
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
    'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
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

function cameraUrl(slug) {
  return `${publicOrigin}/event/${encodeURIComponent(slug)}`;
}

async function parseJson(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) throw new HttpError(413, 'That upload is too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Send a valid photo upload.');
  }
}

function imageFromDataUrl(value) {
  if (typeof value !== 'string') throw new HttpError(400, 'Choose a photo first.');
  const match = value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new HttpError(400, 'Choose a photo your browser can prepare as a JPEG.');
  const bytes = Buffer.from(match[1], 'base64');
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
  if (!safeSlug(slug)) return null;
  const { rows } = await pool.query(
    'select id, invitation_id, slug, title, starts_at, shot_limit, status, created_at from camera_events where slug = $1',
    [slug],
  );
  return rows[0] ?? null;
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
    const result = await client.query(
      `insert into camera_events (id, invitation_id, slug, title, starts_at)
       values ($1, $2, $3, $4, $5)
       on conflict (invitation_id) do update
         set title = excluded.title,
             starts_at = excluded.starts_at,
             updated_at = now()
       returning id, invitation_id, slug, title, starts_at, shot_limit, status`,
      [randomUUID(), claims.invitationId, slug, claims.title.trim().slice(0, 160), claims.startsAt],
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
  const { rows: countRows } = await pool.query(
    'select shots_used from camera_guests where event_id = $1 and guest_id = $2',
    [event.id, guest.guestId],
  );
  const shotsUsed = countRows[0]?.shots_used ?? 0;
  const photos = event.status === 'revealed'
    ? (await pool.query(
        `select id, captured_at from camera_photos
         where event_id = $1 and removed_at is null
         order by captured_at desc`,
        [event.id],
      )).rows.map((photo) => ({ id: photo.id, capturedAt: photo.captured_at, url: `/media/${photo.id}` }))
    : [];
  json(response, 200, {
    event: { title: event.title, startsAt: event.starts_at, status: event.status },
    shotLimit: event.shot_limit,
    shotsUsed,
    remaining: Math.max(0, event.shot_limit - shotsUsed),
    photos,
  });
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
  const safeColor = (value, fallback) => /^#[\da-f]{6}$/i.test(value ?? '') ? value : fallback;
  json(response, 200, {
    event: {
      title: event.title,
      startsAt: event.starts_at,
      status: event.status,
      shotLimit: event.shot_limit,
      slug: event.slug,
    },
    poster: {
      design: String(invitation.design_slug ?? '').replace(/[^a-z0-9-]/gi, ''),
      eventTitle: invitation.event_title || event.title,
      occasion: invitation.occasion || '',
      background: safeColor(invitation.card_background, '#f5f2e9'),
      ink: safeColor(invitation.card_ink, '#17261f'),
      accent: safeColor(invitation.card_accent, '#b47750'),
    },
    guestUrl: cameraUrl(event.slug),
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
  await requireSuitePlan(event);
  if (event.status !== 'collecting') throw new HttpError(409, 'This camera is no longer taking photos.');
  const guest = await requireGuest(request, event);
  const body = await parseJson(request);
  const { bytes, contentType } = imageFromDataUrl(body.dataUrl);
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[contentType];
  const objectKey = `camera/${event.id}/${Date.now().toString(36)}-${randomBytes(12).toString('hex')}.${extension}`;
  const photoId = randomUUID();
  const client = await pool.connect();
  let uploaded = false;
  let shotLimit = event.shot_limit;
  try {
    await client.query('begin');
    const eventState = await client.query(
      'select status, shot_limit from camera_events where id = $1 for update',
      [event.id],
    );
    if (!eventState.rows[0] || eventState.rows[0].status !== 'collecting') {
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
    if (rows[0].shots_used >= shotLimit) {
      throw new HttpError(409, 'You have used all your shots for this event.');
    }

    const bucket = getStorage();
    await bucket.client.send(new PutObjectCommand({
      Bucket: bucket.bucket,
      Key: objectKey,
      Body: bytes,
      ContentType: contentType,
      CacheControl: 'private, no-store',
    }));
    uploaded = true;
    await client.query(
      `insert into camera_photos (id, event_id, guest_id, object_key, content_type, byte_size)
       values ($1, $2, $3, $4, $5, $6)`,
      [photoId, event.id, guest.guestId, objectKey, contentType, bytes.length],
    );
    await client.query(
      'update camera_guests set shots_used = shots_used + 1 where event_id = $1 and guest_id = $2',
      [event.id, guest.guestId],
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    if (uploaded) {
      try {
        const bucket = getStorage();
        await bucket.client.send(new DeleteObjectCommand({ Bucket: bucket.bucket, Key: objectKey }));
      } catch (cleanupError) {
        console.error('camera upload cleanup failed:', cleanupError);
      }
    }
    throw error;
  } finally {
    client.release();
  }

  const { rows } = await pool.query(
    'select shots_used from camera_guests where event_id = $1 and guest_id = $2',
    [event.id, guest.guestId],
  );
  json(response, 201, {
    saved: true,
    shotsUsed: rows[0].shots_used,
    remaining: Math.max(0, shotLimit - rows[0].shots_used),
  });
}

async function updateShotLimit(request, response, event) {
  await requireHost(request, event);
  if (event.status !== 'collecting') throw new HttpError(409, 'The shot limit can only change while the camera is open.');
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
    `update camera_events set status = 'revealed', updated_at = now()
     where id = $1 and status in ('collecting', 'closed')`,
    [event.id],
  );
  json(response, 200, { status: 'revealed' });
}

async function removePhoto(request, response, photoId) {
  if (!/^[a-f0-9-]{36}$/i.test(photoId)) throw new HttpError(404, 'Photo not found.');
  const client = await pool.connect();
  let objectKey = null;
  try {
    await client.query('begin');
    const { rows } = await client.query(
      `select p.id, p.event_id, p.object_key, e.invitation_id, e.status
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
    objectKey = photo.object_key;
    await client.query(
      'update camera_photos set removed_at = now(), object_key = null where id = $1',
      [photoId],
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  if (objectKey) {
    try {
      const bucket = getStorage();
      await bucket.client.send(new DeleteObjectCommand({ Bucket: bucket.bucket, Key: objectKey }));
    } catch (error) {
      console.error('camera photo storage cleanup failed:', error);
      throw new HttpError(502, 'The photo is hidden, but storage cleanup failed. The scheduled image sweep will retry.');
    }
  }
  json(response, 200, { removed: true });
}

async function servePhoto(request, response, photoId) {
  if (!/^[a-f0-9-]{36}$/i.test(photoId)) throw new HttpError(404, 'Photo not found.');
  const { rows } = await pool.query(
    `select p.object_key, p.content_type, p.byte_size, p.event_id, p.removed_at,
            e.invitation_id, e.status
     from camera_photos p join camera_events e on e.id = p.event_id
     where p.id = $1`,
    [photoId],
  );
  const photo = rows[0];
  if (!photo || photo.removed_at || !photo.object_key) throw new HttpError(404, 'Photo not found.');
  const event = { id: photo.event_id, invitation_id: photo.invitation_id };
  await requireSuitePlan(event);
  const authorizedHost = Boolean(hostClaims(request, event));
  if (!authorizedHost && photo.status !== 'revealed') throw new HttpError(404, 'Photo not found.');

  const bucket = getStorage();
  const object = await bucket.client.send(
    new GetObjectCommand({ Bucket: bucket.bucket, Key: photo.object_key }),
  );
  if (!object.Body) throw new HttpError(404, 'Photo not found.');
  const bytes = await object.Body.transformToByteArray();
  response.writeHead(200, {
    ...commonHeaders(),
    'content-type': photo.content_type,
    'content-length': bytes.byteLength,
    'cache-control': photo.status === 'revealed' ? 'public, max-age=300' : 'private, no-store',
    'cross-origin-resource-policy': 'same-origin',
  });
  response.end(Buffer.from(bytes));
}

async function serveStatic(response, asset) {
  const allowed = new Map([
    ['camera.js', ['text/javascript; charset=utf-8', 'camera.js']],
    ['camera.css', ['text/css; charset=utf-8', 'camera.css']],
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
  if (method === 'GET' && (pathname === '/' || /^\/(event|host)\/[A-Za-z0-9_-]+$/.test(pathname))) {
    if (pathname.startsWith('/event/')) {
      const slug = pathname.slice('/event/'.length);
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
  if (method === 'GET' && pathname.startsWith('/assets/')) {
    return serveStatic(response, pathname.slice('/assets/'.length));
  }
  if (method === 'GET' && pathname.startsWith('/media/')) {
    return servePhoto(request, response, pathname.slice('/media/'.length));
  }

  const publicMatch = pathname.match(/^\/api\/events\/([A-Za-z0-9_-]{20,32})$/);
  if (method === 'GET' && publicMatch) {
    const event = await findEvent(publicMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return publicEvent(request, response, event);
  }
  const uploadMatch = pathname.match(/^\/api\/events\/([A-Za-z0-9_-]{20,32})\/photos$/);
  if (method === 'POST' && uploadMatch) {
    const event = await findEvent(uploadMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    return uploadPhoto(request, response, event);
  }
  const hostEventMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})$/);
  if (hostEventMatch) {
    const event = await findEvent(hostEventMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    if (method === 'GET') return hostEvent(request, response, event);
    if (method === 'PATCH') return updateShotLimit(request, response, event);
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
  const qrMatch = pathname.match(/^\/api\/host\/events\/([A-Za-z0-9_-]{20,32})\/qr\.svg$/);
  if (method === 'GET' && qrMatch) {
    const event = await findEvent(qrMatch[1]);
    if (!event) throw new HttpError(404, 'That event camera could not be found.');
    await requireHost(request, event);
    const svg = await QRCode.toString(cameraUrl(event.slug), {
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
