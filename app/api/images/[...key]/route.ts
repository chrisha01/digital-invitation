import { getStoredImage } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

/** Serves invitation artwork from the private object bucket. */
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await ctx.params;
  const key = segments.join('/');
  if (
    key.length > 512 ||
    !/^invitations\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9-]+\.(jpg|png|webp|gif|avif)$/i.test(key)
  ) {
    return new Response('Not found', { status: 404 });
  }

  try {
    const image = await getStoredImage(key);
    if (!image || !IMAGE_TYPES.has(image.contentType)) {
      return new Response('Not found', { status: 404 });
    }
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        'content-type': image.contentType,
        'content-length': String(image.bytes.byteLength),
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('could not read invitation image', error);
    return new Response('Image unavailable', { status: 502 });
  }
}
