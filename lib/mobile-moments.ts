import { cameraServiceOrigin, createCameraTicket } from './camera-integration';
import { getPool } from './db';
import type { Invitation } from './types';

export class MomentsError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

const photoIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const validMomentsPhotoId = (value: string) => photoIdPattern.test(value);

async function momentsQuery(sql: string, values: string[]) {
  try {
    return await getPool().query(sql, values);
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === '42P01') {
      throw new MomentsError(503, 'Gatherly Moments database setup is incomplete. Apply the camera migrations to the Gatherly database.');
    }
    if (code === '42501') {
      throw new MomentsError(503, 'Gatherly Moments cannot access its database. Check the database permissions.');
    }
    throw new MomentsError(503, 'Gatherly Moments could not reach its database. Try again shortly.');
  }
}

export async function momentsExists(invitationId: string) {
  const { rows } = await momentsQuery('select 1 from camera_events where invitation_id = $1', [invitationId]);
  return rows.length > 0;
}

export async function momentsPhotoBelongsTo(invitationId: string, photoId: string) {
  if (!validMomentsPhotoId(photoId)) return false;
  const { rows } = await momentsQuery(
    `select 1 from camera_photos p join camera_events e on e.id = p.event_id
     where e.invitation_id = $1 and p.id = $2 and p.removed_at is null`,
    [invitationId, photoId],
  );
  return rows.length > 0;
}

type CameraSession = { origin: string; cookie: string; slug: string };

async function exchangeMomentsSession(invitation: Invitation): Promise<CameraSession> {
  let origin: string;
  let ticket: string;
  try {
    origin = cameraServiceOrigin();
    ticket = createCameraTicket(invitation);
  } catch {
    throw new MomentsError(503, 'Gatherly Moments connection is not configured. Check the camera URL and integration secret on the Gatherly server.');
  }
  const handoff = new URL('/handoff', origin);
  handoff.searchParams.set('ticket', ticket);
  let response: Response;
  try {
    response = await fetch(handoff, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15000) });
  } catch {
    throw new MomentsError(503, 'The Gatherly Moments service could not be reached. Check that the camera service is running at the configured URL.');
  }
  const location = response.headers.get('location') ?? '';
  let slug: string | undefined;
  try {
    const target = new URL(location, origin);
    if (location && target.origin === origin && !target.username && !target.password && !target.search && !target.hash) {
      slug = /^\/host\/([A-Za-z0-9_-]{20,32})$/.exec(target.pathname)?.[1];
    }
  } catch { /* A malformed redirect is handled below. */ }
  const cookie = /(?:^|,\s*)(gatherly_camera_host=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)(?:;|$)/
    .exec(response.headers.get('set-cookie') ?? '')?.[1];
  await response.body?.cancel();
  if (response.status === 401 || response.status === 409) {
    throw new MomentsError(503, 'The camera service rejected the secure handoff. Check that both services use the same integration secret.');
  }
  if (response.status === 403) {
    throw new MomentsError(503, 'The camera service could not confirm the Suite plan. Check that both services use the same database.');
  }
  if (response.status >= 500) {
    throw new MomentsError(503, 'The camera service is temporarily unavailable. Check its server status and database connection.');
  }
  if (response.status !== 303 || !slug || !cookie) {
    throw new MomentsError(503, 'The camera service returned an unexpected handoff. Check the configured camera URL and proxy settings.');
  }
  return { origin, cookie, slug };
}

// A gallery can request several photos concurrently. Share the short-lived
// server-side handoff while each request still checks its own Gatherly access.
const sessions = new Map<string, { expires: number; session: Promise<CameraSession> }>();
export function openMomentsSession(invitation: Invitation): Promise<CameraSession> {
  const key = JSON.stringify([invitation.id, invitation.event.title, invitation.title, invitation.event.startsAt]);
  const cached = sessions.get(key);
  if (cached && cached.expires > Date.now()) return cached.session;
  if (cached) sessions.delete(key);
  if (sessions.size >= 128) sessions.delete(sessions.keys().next().value!);
  const session = exchangeMomentsSession(invitation);
  const entry = { expires: Date.now() + 5 * 60_000, session };
  sessions.set(key, entry);
  void session.catch(() => { if (sessions.get(key) === entry) sessions.delete(key); });
  return session;
}

export async function cameraRequest(session: CameraSession, path: string, method = 'GET', body?: object) {
  // Callers supply only paths constructed from validated identifiers and fixed actions.
  let response: Response;
  try {
    response = await fetch(new URL(path, session.origin), {
      method, redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(20000),
      headers: { cookie: session.cookie, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new MomentsError(503, 'The Gatherly Moments service could not be reached. Check that the camera service is running at the configured URL.');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: string } | null;
    if (response.status === 401) {
      for (const [key, entry] of sessions) {
        void entry.session.then(value => { if (value === session) sessions.delete(key); }).catch(() => {});
      }
      throw new MomentsError(503, 'The camera service rejected its session. Retry Moments or check the camera service configuration.');
    }
    if (response.status === 403) {
      throw new MomentsError(503, 'The camera service could not confirm the Suite plan. Check that both services use the same database.');
    }
    if (response.status === 404 && !path.startsWith('/media/') && !path.startsWith('/api/host/photos/')) {
      throw new MomentsError(503, 'The camera service could not find this camera. Check the configured service and database.');
    }
    const status = [400, 404, 409, 502].includes(response.status) ? response.status : 503;
    throw new MomentsError(status, status !== 503 && typeof data?.error === 'string'
      ? data.error.slice(0, 240) : 'The camera service returned an error. Check its server status and database connection.');
  }
  return response;
}

type CameraData = {
  event: { title: string; startsAt: string | null; opensAt: string | null; closesAt: string | null;
    revealAt: string | null; manualRevealPaused: boolean; status: string; shotLimit: number };
  guestUrl: string; stats: { photos: number; guests: number };
  photos: { id: string; guestId: string; capturedAt: string }[];
};

export async function readMoments(session: CameraSession) {
  const response = await cameraRequest(session, '/api/host/events/' + session.slug);
  const data = await response.json().catch(() => null) as CameraData | null;
  if (!data?.event || !data.stats || !Array.isArray(data.photos) || typeof data.guestUrl !== 'string') {
    throw new MomentsError(503, 'The camera service returned an unexpected response. Check that the service is up to date.');
  }
  let guest: URL;
  try { guest = new URL(data.guestUrl); }
  catch { throw new MomentsError(503, 'The camera service returned an invalid guest link. Check its public URL configuration.'); }
  if (guest.origin !== session.origin || !/^\/(?:e|event)\/[A-Za-z0-9_-]{12,32}$/.test(guest.pathname)
      || guest.username || guest.password || guest.search || guest.hash) {
    throw new MomentsError(503, 'Gatherly Moments returned an invalid guest link.');
  }
  const { title, startsAt, opensAt, closesAt, revealAt, manualRevealPaused, status, shotLimit } = data.event;
  return {
    available: true, event: { title, startsAt, opensAt, closesAt, revealAt, manualRevealPaused, status, shotLimit },
    guestUrl: guest.href, stats: { photos: data.stats.photos, guests: data.stats.guests },
    photos: data.photos.map(({ id, guestId, capturedAt }) => ({ id, guestId, capturedAt })),
  };
}

export const emptyMoments = () => ({
  available: true, event: null, guestUrl: null, stats: { photos: 0, guests: 0 }, photos: [],
});
