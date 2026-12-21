import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { momentsAllowed } from '@/lib/plan-caps';
import { getInvitation, ownerPlan } from '@/lib/store';
import { excludedMomentPhotos } from '@/lib/moderation';
import {
  cameraRequest, emptyMoments, MomentsError, momentsExists, momentsPhotoBelongsTo,
  openMomentsSession, readMoments, validMomentsPhotoId,
} from '@/lib/mobile-moments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' };
const json = (body: object, status = 200) => Response.json(body, { status, headers });

async function authorize(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await mobileUserFromRequest(request);
  if (!user) throw new MomentsError(401, 'Sign in again to continue.');
  const { id } = await context.params;
  if (!id || id.length > 160) throw new MomentsError(404, 'Invitation not found.');
  const inv = await getInvitation(id);
  if (!inv || !canManage(inv, user)) throw new MomentsError(404, 'Invitation not found.');
  if (!momentsAllowed(await ownerPlan(inv.ownerId))) {
    throw new MomentsError(403, 'Gatherly Moments is included with the Suite plan.');
  }
  return { inv, viewerKey: 'user:' + user.id };
}

async function visibleMoments(inv: Awaited<ReturnType<typeof authorize>>['inv'], viewerKey: string) {
  const data = await readMoments(await openMomentsSession(inv));
  const excluded = await excludedMomentPhotos(inv.id, viewerKey);
  return { ...data, photos: data.photos.filter(photo => !excluded.has(photo.id)) };
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new MomentsError(400, 'Invalid request.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new MomentsError(400, 'Invalid request.');
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        await reader.cancel();
        throw new MomentsError(413, 'Request is too large.');
      }
      chunks.push(Buffer.from(value));
    }
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch (error) {
    if (error instanceof MomentsError) throw error;
    throw new MomentsError(400, 'Invalid request.');
  }
}

function failure(error: unknown) {
  if (error instanceof MomentsError) return json({ error: error.message }, error.status);
  return json({ error: 'Gatherly Moments is temporarily unavailable.' }, 503);
}

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { inv, viewerKey } = await authorize(request, context);
    const query = new URL(request.url).searchParams;
    if (query.get('qr') === '1') {
      if (!await momentsExists(inv.id)) return json({ error: 'Camera not found.' }, 404);
      const session = await openMomentsSession(inv);
      const response = await cameraRequest(session, '/api/host/events/' + session.slug + '/qr.svg');
      if (!response.headers.get('content-type')?.toLowerCase().startsWith('image/svg+xml')) {
        await response.body?.cancel();
        return json({ error: 'QR code unavailable.' }, 503);
      }
      return new Response(response.body, { headers: { ...headers, 'content-type': 'image/svg+xml' } });
    }
    const photoId = query.get('photoId');
    if (photoId !== null) {
      if (!validMomentsPhotoId(photoId) || !await momentsPhotoBelongsTo(inv.id, photoId)) {
        return json({ error: 'Photo not found.' }, 404);
      }
      if ((await excludedMomentPhotos(inv.id, viewerKey)).has(photoId)) return json({ error: 'Photo not found.' }, 404);
      const session = await openMomentsSession(inv);
      const response = await cameraRequest(session, '/media/' + photoId);
      const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
      if (!type || !['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
        await response.body?.cancel();
        return json({ error: 'Photo unavailable.' }, 503);
      }
      return new Response(response.body, { headers: { ...headers, 'content-type': type } });
    }
    if (!await momentsExists(inv.id)) return json(emptyMoments());
    return json(await visibleMoments(inv, viewerKey));
  } catch (error) { return failure(error); }
}

async function mutate(request: Request, context: Context) {
  try {
    const { inv, viewerKey } = await authorize(request, context);
    const body = await readBody(request);
    const action = body.action;
    if (request.method === 'POST' && action === 'create') {
      return json(await visibleMoments(inv, viewerKey));
    }
    let method: string;
    let suffix = '';
    let payload: object | undefined;
    if (request.method === 'PATCH' && action === 'shotLimit') {
      if (!Number.isInteger(body.shotLimit) || Number(body.shotLimit) < 1 || Number(body.shotLimit) > 20) {
        throw new MomentsError(400, 'Choose between 1 and 20 shots per guest.');
      }
      method = 'PATCH';
      payload = { shotLimit: body.shotLimit };
    } else if (request.method === 'PATCH' && action === 'schedule') {
      const validDate = (value: unknown) => value === null ||
        (typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value)));
      if (![body.opensAt, body.closesAt, body.revealAt].every(validDate)) {
        throw new MomentsError(400, 'Choose valid camera and reveal times.');
      }
      method = 'PATCH';
      suffix = '/settings';
      payload = { opensAt: body.opensAt, closesAt: body.closesAt, revealAt: body.revealAt };
    } else if (request.method === 'POST' && (action === 'close' || action === 'reveal' || action === 'hide')) {
      method = 'POST';
      suffix = '/' + (action === 'hide' ? 'unreveal' : action);
    } else if (request.method === 'POST' && action === 'removePhoto') {
      if (typeof body.photoId !== 'string' || !validMomentsPhotoId(body.photoId) ||
          !await momentsPhotoBelongsTo(inv.id, body.photoId)) throw new MomentsError(404, 'Photo not found.');
      if (!await momentsExists(inv.id)) throw new MomentsError(404, 'Camera not found.');
      const session = await openMomentsSession(inv);
      const response = await cameraRequest(session, '/api/host/photos/' + body.photoId, 'DELETE');
      await response.body?.cancel();
      return json(await visibleMoments(inv, viewerKey));
    } else throw new MomentsError(400, 'Unknown Moments action.');

    if (!await momentsExists(inv.id)) throw new MomentsError(409, 'Set up the camera first.');
    const session = await openMomentsSession(inv);
    const response = await cameraRequest(session, '/api/host/events/' + session.slug + suffix, method, payload);
    await response.body?.cancel();
    return json(await visibleMoments(inv, viewerKey));
  } catch (error) { return failure(error); }
}

export const PATCH = mutate;
export const POST = mutate;
