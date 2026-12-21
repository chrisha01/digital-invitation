import { NextResponse } from 'next/server';
import { eventEditorUserFromRequest as currentUserFromRequest } from '@/lib/event-page-editor-auth';
import { draftProofFromRequest, hasDraftAccess } from '@/lib/draft-access';
import { getPool } from '@/lib/db';
import { rateGate } from '@/lib/rate-limit';
import { hasContentRules } from '@/lib/content-rules';
import {
  imageStorageUsage,
  MAX_ACCOUNT_IMAGE_BYTES,
  MAX_ACCOUNT_IMAGE_OBJECTS,
  MAX_IMAGE_BYTES,
  putImage,
  sniffImageType,
  storageConfigured,
} from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One image per request; enough for an editor session, cheap to abuse. */
const UPLOADS_PER_HOUR = 60;
/** A single image plus room for multipart boundaries and headers. */
const MAX_UPLOAD_BODY_BYTES = MAX_IMAGE_BYTES + 64_000;

/** Read at most the accepted request size before asking the multipart parser. */
async function readBoundedBody(request: Request): Promise<Uint8Array | null> {
  const declaredLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BODY_BYTES) return null;
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_UPLOAD_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BODY_BYTES) {
    return NextResponse.json({ error: 'That upload is too large.' }, { status: 413 });
  }

  const gate = await rateGate(request, 'upload', UPLOADS_PER_HOUR, 60 * 60 * 1000);
  if (!gate.ok) return gate.response;

  const user = await currentUserFromRequest(request);
  if (!user) {
    // Anonymous card artwork is stored inline in the invitation document by
    // the browser uploader. A verified draft cookie opts into that fallback;
    // it does not grant access to the shared object bucket.
    const proof = draftProofFromRequest(request);
    if (proof && await hasDraftAccess(request, proof.invitationId)) {
      return gate.applyCookie(
        NextResponse.json({ error: 'Anonymous draft images are stored with the draft.' }, { status: 503 }),
      );
    }
    return gate.applyCookie(NextResponse.json({ error: 'Sign in first.' }, { status: 401 }));
  }

  if (!await hasContentRules('user:' + user.id)) {
    return gate.applyCookie(NextResponse.json({ error: 'Accept the content rules before uploading.', code: 'CONTENT_RULES_REQUIRED' }, { status: 403 }));
  }

  if (!storageConfigured()) {
    return gate.applyCookie(
      NextResponse.json(
        { error: 'Object storage is not configured on this server.' },
        { status: 503 },
      ),
    );
  }

  const boundedBody = await readBoundedBody(request).catch(() => null);
  if (!boundedBody) {
    return gate.applyCookie(
      NextResponse.json({ error: 'That upload is too large.' }, { status: 413 }),
    );
  }
  const boundedHeaders = new Headers(request.headers);
  boundedHeaders.delete('content-length');
  boundedHeaders.delete('transfer-encoding');
  const formBody = new ArrayBuffer(boundedBody.byteLength);
  new Uint8Array(formBody).set(boundedBody);
  const formRequest = new Request(request.url, {
    method: request.method,
    headers: boundedHeaders,
    body: formBody,
  });
  const form = await formRequest.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return gate.applyCookie(NextResponse.json({ error: 'Attach an image.' }, { status: 400 }));
  }
  if (file.size === 0) {
    return gate.applyCookie(NextResponse.json({ error: 'That file is empty.' }, { status: 400 }));
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return gate.applyCookie(
      NextResponse.json(
        { error: `Please choose an image under ${MAX_IMAGE_BYTES / 1_000_000} MB.` },
        { status: 413 },
      ),
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  // sniffImageType only ever returns a type this app can store.
  const contentType = sniffImageType(bytes);
  if (!contentType) {
    return gate.applyCookie(
      NextResponse.json({ error: 'Use a JPEG, PNG, WebP, GIF or AVIF image.' }, { status: 400 }),
    );
  }

  try {
    // Serialize the account's usage check and write to avoid parallel requests
    // racing past the storage ceiling. The editor keeps its existing URL flow.
    const client = await getPool().connect();
    let transactionOpen = false;
    let url: string;
    try {
      await client.query('begin');
      transactionOpen = true;
      await client.query('select id from users where id = $1 for update', [user.id]);
      const usage = await imageStorageUsage(user.id);
      if (
        usage.bytes + bytes.byteLength > MAX_ACCOUNT_IMAGE_BYTES + MAX_IMAGE_BYTES ||
        usage.objects + 1 > MAX_ACCOUNT_IMAGE_OBJECTS + 1
      ) {
        await client.query('rollback');
        transactionOpen = false;
        return gate.applyCookie(
          NextResponse.json(
            { error: 'This account has reached its image storage limit. Remove an unused image and try again.' },
            { status: 409 },
          ),
        );
      }
      url = await putImage(user.id, bytes, contentType);
      await client.query('commit');
      transactionOpen = false;
    } catch (error) {
      if (transactionOpen) await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
    return gate.applyCookie(NextResponse.json({ url }));
  } catch (error) {
    console.error('upload failed', error);
    return gate.applyCookie(
      NextResponse.json({ error: 'Could not store that image. Try again.' }, { status: 502 }),
    );
  }
}
