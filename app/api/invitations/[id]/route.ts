import { NextResponse, type NextRequest } from 'next/server';
import { canManage, isOwner } from '@/lib/access';
import { currentUserFromRequest, readSession, SESSION_COOKIE } from '@/lib/auth';
import { DESIGNS } from '@/lib/designs';
import { canAttachGiftImages, canAttachManagedImages, discardImages, imageUrls } from '@/lib/images';
import { PLAN_LABELS } from '@/lib/plan-caps';
import { deleteInvitation, getInvitation, mutateInvitation } from '@/lib/store';
import type { Invitation } from '@/lib/types';
import { clearDraftCookie, draftProofFromRequest, hasDraftAccess } from '@/lib/draft-access';
import { isLegacyPublicImageUrl, objectKey } from '@/lib/storage';
import { parseGuestInfo } from '@/lib/guest-info';
import { anonymousRulesAccepted, hasContentRules } from '@/lib/content-rules';

export const dynamic = 'force-dynamic';

/** The sections a design save may change, and the only ones it may change. */
const EDITABLE = [
  'title',
  'subject',
  'designSlug',
  'card',
  'envelope',
  'backdrop',
  'event',
  'settings',
  'discoverability',
  'page',
  'blocks',
] as const;

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(request);
  const { id } = await ctx.params;
  const invitation = await getInvitation(id);
  if (!invitation || (!canManage(invitation, user) && !(!invitation.ownerId && await hasDraftAccess(request, id)))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  return NextResponse.json({ invitation }, { headers: { 'cache-control': 'private, no-store' } });
}

export async function PUT(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUserFromRequest(request);
  const { id } = await ctx.params;
  const existing = await getInvitation(id);
  if (!existing || (!canManage(existing, user) && !(!existing.ownerId && await hasDraftAccess(request, id)))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as Partial<Invitation> | null;
  if (!body || typeof body !== 'object' || body.id !== id) {
    return NextResponse.json({ error: 'Invalid invitation payload' }, { status: 400 });
  }
  if (!body.card || !Array.isArray(body.card.layers) || !body.event || !body.settings || !body.page) {
    return NextResponse.json({ error: 'Invitation payload is missing sections' }, { status: 400 });
  }
  if (body.settings.visibility !== undefined &&
      !['link-only', 'private', 'public'].includes(body.settings.visibility)) {
    return NextResponse.json({ error: 'Choose a valid invitation visibility.' }, { status: 400 });
  }

  const guestInfo = parseGuestInfo(body.event.guestInfo ?? existing.event.guestInfo);
  if (!guestInfo.ok) return NextResponse.json({ error: guestInfo.error }, { status: 400 });
  if (!canAttachGiftImages(guestInfo.value, user?.id ?? null, existing.ownerId ?? null, imageUrls(existing))) {
    return NextResponse.json({ error: 'Choose gift photos uploaded by the event owner or your account.' }, { status: 403 });
  }
  if (!canAttachManagedImages(imageUrls({ card: body.card, backdrop: body.backdrop }), user?.id ?? null,
    existing.ownerId ?? null, imageUrls(existing))) {
    return NextResponse.json({ error: 'Choose photos uploaded by the event owner or your account.' }, { status: 403 });
  }
  const existingImages = new Set(imageUrls(existing));
  const addedImages = imageUrls({ card: body.card, backdrop: body.backdrop, event: { guestInfo: guestInfo.value } })
    .some(url => !existingImages.has(url));
  if (addedImages && !(user ? await hasContentRules('user:' + user.id) : await anonymousRulesAccepted(request))) {
    return NextResponse.json({ error: 'Accept the content rules before adding photos.', code: 'CONTENT_RULES_REQUIRED' }, { status: 403 });
  }
  body.event = { ...body.event, guestInfo: guestInfo.value };

  // Invitation artwork is shared through personal guest links. Public
  // discovery is controlled separately by the published Event Page.
  body.settings = { ...body.settings, visibility: 'private' };
  const nextVisibility = 'private';
  if (nextVisibility === 'private') {
    const legacyKeys = imageUrls(existing)
      .filter(isLegacyPublicImageUrl)
      .map(objectKey)
      .filter((key): key is string => key !== null);
    const keepsPublicImage = imageUrls(body).some((url) =>
      isLegacyPublicImageUrl(url) || legacyKeys.includes(objectKey(url) ?? ''),
    );
    if (keepsPublicImage) {
      return NextResponse.json({
        error: 'Replace or remove images from the old public storage link before saving this invitation as private. The old image URL may remain available outside Gatherly until its public storage or CDN cache is disabled or cleared.',
      }, { status: 409 });
    }
  }

  let discoverability = body.discoverability;
  if (discoverability !== undefined && discoverability !== null) {
    if (typeof discoverability !== 'object' || typeof discoverability.area !== 'string') {
      return NextResponse.json({ error: 'Enter a public area for nearby search.' }, { status: 400 });
    }
    const area = discoverability.area.trim().slice(0, 100);
    const latitude = discoverability.latitude;
    const longitude = discoverability.longitude;
    const hasCoordinates = latitude !== undefined || longitude !== undefined;
    if (hasCoordinates && (
      typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    )) {
      return NextResponse.json({ error: 'Set a valid venue location for nearby search.' }, { status: 400 });
    }
    discoverability = {
      area,
      ...(hasCoordinates ? {
        latitude: Math.round(latitude! * 100) / 100,
        longitude: Math.round(longitude! * 100) / 100,
      } : {}),
    };
  }

  const before = imageUrls(existing);

  // The read, the merge and the write happen inside one locked transaction: the
  // editor autosaves the document it loaded, so a reply that arrives mid-edit
  // must be merged into rather than overwritten by that older copy.
  const updated = await mutateInvitation(id, (current) => {
    const draft = current as unknown as Record<string, unknown>;
    for (const section of EDITABLE) {
      const value = section === 'discoverability'
        ? discoverability
        : (body as Record<string, unknown>)[section];
      if (value !== undefined) draft[section] = value;
    }
    // Guests, replies, ownership, co-host access, send history and the seating
    // plan belong to their own endpoints; a design save never touches them.
  });
  if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // A replaced photo leaves an object behind; remove it once the save is stored.
  const after = imageUrls(updated);
  await discardImages(before.filter((url) => !after.includes(url)));
  return NextResponse.json({ invitation: updated }, { headers: { 'cache-control': 'private, no-store' } });
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await readSession(request.cookies.get(SESSION_COOKIE)?.value);
  const { id } = await ctx.params;
  const existing = await getInvitation(id);
  const isDraftOwner = Boolean(existing && !existing.ownerId && await hasDraftAccess(request, id));
  if (!existing || (!isOwner(existing, user) && !isDraftOwner)) {
    return NextResponse.json({ error: 'Only the owner can delete this invitation.' }, { status: 403 });
  }
  try {
    const removed = imageUrls(existing);
    await deleteInvitation(id);
    // Deleting the row first means the reference check cannot see this invitation.
    await discardImages(removed);
    const response = NextResponse.json({ ok: true });
    if (isDraftOwner) {
      clearDraftCookie(response, id, draftProofFromRequest(request)?.invitationId);
    }
    return response;
  } catch (error) {
    console.error('Error deleting invitation:', error instanceof Error ? error.stack : error);
    return NextResponse.json(
      { error: 'Failed to delete invitation. Please try again.' },
      { status: 500 }
    );
  }
}
