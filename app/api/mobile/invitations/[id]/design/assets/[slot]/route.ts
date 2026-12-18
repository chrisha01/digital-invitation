import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { getInvitation, isExpiredInvitationDraft } from '@/lib/store';
import { getStoredImage, MAX_IMAGE_BYTES, objectKey, sniffImageType } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'",
};

function missing() {
  return new Response('Not found', { status: 404, headers });
}

/** Serve only artwork attached to an invitation the signed-in host can manage. */
export async function GET(request: Request, context: { params: Promise<{ id: string; slot: string }> }) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return new Response('Unauthorized', { status: 401, headers });
    const { id, slot } = await context.params;
    if (slot !== 'photo' && slot !== 'portrait' && slot !== 'backdrop') return missing();
    if (await isExpiredInvitationDraft(id)) return missing();
    const invitation = await getInvitation(id);
    if (!invitation || !canManage(invitation, user)) return missing();
    const reference = slot === 'backdrop' ? invitation.backdrop?.image : invitation.card[slot];
    if (!reference || typeof reference !== 'string') return missing();

    let bytes: Uint8Array | null = null;
    if (/^data:/i.test(reference)) {
      if (reference.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 40) return missing();
      const match = /^data:image\/(jpeg|png|webp|gif|avif);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(reference);
      if (!match || match[2].length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) return missing();
      bytes = Buffer.from(match[2], 'base64');
    } else {
      // Resolve only keys belonging to the configured storage. Never fetch a URL
      // supplied by an invitation or by the requesting client.
      const key = objectKey(reference);
      if (!key) return missing();
      const image = await getStoredImage(key);
      if (!image) return missing();
      bytes = image.bytes;
    }
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return missing();
    const contentType = sniffImageType(bytes);
    if (!contentType) return missing();
    return new Response(new Uint8Array(bytes).buffer, { headers: { ...headers, 'Content-Type': contentType } });
  } catch {
    return new Response('Image unavailable', { status: 503, headers });
  }
}
