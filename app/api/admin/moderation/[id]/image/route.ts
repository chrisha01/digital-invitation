import { adminAccess } from '@/lib/admin-access';
import { getPool } from '@/lib/db';
import { getPrivateCameraImage, getStoredImage, objectKey } from '@/lib/storage';
import { getInvitation } from '@/lib/store';

export const dynamic = 'force-dynamic';
const missing = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'private, no-store' } });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if ((await adminAccess()).status !== 'authorized') return missing();
  const { id } = await params;
  if (!/^[a-f\d-]{36}$/i.test(id)) return missing();
  const { rows: [report] } = await getPool().query<{ target_type: string; invitation_id: string; target_id: string }>(
    'select target_type, invitation_id, target_id from moderation_reports where id=$1', [id],
  );
  if (!report) return missing();
  let image: Awaited<ReturnType<typeof getStoredImage>> = null;
  if (report.target_type === 'photo') {
    const inv = await getInvitation(report.invitation_id);
    const url = inv?.eventPage?.published?.gallery?.find(p => p.id === report.target_id)?.image;
    const key = url ? objectKey(url) : null;
    if (key) image = await getStoredImage(key);
  } else if (report.target_type === 'moment' && /^[a-f\d-]{36}$/i.test(report.target_id)) {
    const { rows: [photo] } = await getPool().query<{ object_key: string }>(
      `select p.object_key from camera_photos p join camera_events e on e.id=p.event_id
       where e.invitation_id=$1 and p.id=$2 and p.removed_at is null`, [report.invitation_id, report.target_id],
    );
    if (photo?.object_key) image = await getPrivateCameraImage(photo.object_key);
  }
  if (!image || !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(image.contentType)) return missing();
  return new Response(new Uint8Array(image.bytes), { headers: {
    'content-type': image.contentType, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
  } });
}
