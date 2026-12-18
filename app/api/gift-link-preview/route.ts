import { NextResponse } from 'next/server';
import { eventEditorUserFromRequest as currentUserFromRequest } from '@/lib/event-page-editor-auth';
import { draftProofFromRequest, hasDraftAccess } from '@/lib/draft-access';
import { giftLinkPreview, giftPreviewImage } from '@/lib/gift-link-preview';
import { rateGate } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch { return null; }
  finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
  const headers = { 'cache-control': 'private, no-store' };
  const gate = await rateGate(request, 'gift-link-preview', 30, 60 * 60 * 1000);
  if (!gate.ok) return gate.response;
  const user = await currentUserFromRequest(request);
  const proof = user ? null : draftProofFromRequest(request);
  if (!user && !(proof && await hasDraftAccess(request, proof.invitationId))) {
    return NextResponse.json({ error: 'Sign in or open your draft first.' }, { status: 401, headers });
  }
  if (Number(request.headers.get('content-length') ?? 0) > 4096) {
    return NextResponse.json({ error: 'Link is too long.' }, { status: 413, headers });
  }
  const body = await readBody(request) as { url?: unknown; imageOnly?: unknown } | null;
  if (typeof body?.url !== 'string' || body.url.length > 2048) {
    return NextResponse.json({ error: 'Enter a valid store link.' }, { status: 400, headers });
  }
  try {
    if (body.imageOnly === true) {
      return gate.applyCookie(NextResponse.json({ imageData: await giftPreviewImage(body.url) }, { headers }));
    }
    return gate.applyCookie(NextResponse.json(await giftLinkPreview(body.url), { headers }));
  } catch {
    return gate.applyCookie(NextResponse.json({
      error: 'This store could not be previewed. You can still add a photo manually.',
    }, { status: 422, headers }));
  }
}
