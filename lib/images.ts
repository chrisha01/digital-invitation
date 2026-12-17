import { deleteImage, objectKey } from './storage';
import { isImageReferenced, listImageUrls } from './store';
import { eventPageAssetImages, isEventBackgroundImage, type EventPageConfig, type EventPageState } from './event-page';
import type { GuestInfo } from './types';

type WithImages = {
  card?: { photo?: string | null; portrait?: string | null } | null;
  backdrop?: { image?: string | null } | null;
  event?: { guestInfo?: { registryImage?: string | null; gifts?: GuestInfo['gifts'] } | null } | null;
  eventPage?: {
    draft?: EventPageConfig;
    published?: EventPageConfig;
    retainedImages?: EventPageState['retainedImages'];
  } | null;
};

/** The image slots an invitation keeps an uploaded image in. */
export function imageUrls(invitation: WithImages | null): string[] {
  const candidates = [
    invitation?.card?.photo,
    invitation?.card?.portrait,
    invitation?.backdrop?.image,
    invitation?.event?.guestInfo?.registryImage,
    ...(invitation?.event?.guestInfo?.gifts?.map(gift => gift.image) ?? []),
    invitation?.eventPage?.draft?.customBackground?.image,
    invitation?.eventPage?.published?.customBackground?.image,
    ...eventPageAssetImages(invitation?.eventPage?.draft),
    ...eventPageAssetImages(invitation?.eventPage?.published),
    ...(invitation?.eventPage?.retainedImages ?? [])
      .filter(item => Date.parse(item.expiresAt) > Date.now() && isEventBackgroundImage(item.url))
      .map(item => item.url),
  ];
  return candidates.filter((url): url is string => typeof url === 'string' && url.length > 0);
}

/** A host can attach only their own uploads, the owner's uploads, or an existing reference. */
export function canAttachGiftImages(info: GuestInfo | undefined, userId: string | null, ownerId: string | null, existing: string[] = []): boolean {
  return canAttachManagedImages([info?.registryImage, ...(info?.gifts?.map(gift => gift.image) ?? [])], userId, ownerId, existing);
}

/** Managed object keys must belong to the editor or already be attached here. */
export function canAttachManagedImages(urls: (string | null | undefined)[], userId: string | null, ownerId: string | null, existing: string[] = []) {
  return urls.every(url => {
    if (!url) return true;
    const managedPath = url.split('?')[0];
    const key = objectKey(url) ?? (isEventBackgroundImage(managedPath) ? managedPath.slice('/api/images/'.length) : null);
    if (!key) return true;
    const imageOwner = key.split('/')[1];
    return imageOwner === userId || imageOwner === ownerId || existing.some(reference =>
      reference === url || objectKey(reference) === key);
  });
}

/** Retain removed draft artwork for undo without accepting client-supplied references. */
export function retainedEventPageImages(previous: EventPageState, next: EventPageConfig): NonNullable<EventPageState['retainedImages']> {
  const now = Date.now();
  const assets = (config: EventPageConfig) => [config.customBackground?.image, ...eventPageAssetImages(config)]
    .filter(isEventBackgroundImage);
  const nextImages = new Set(assets(next));
  const retained = new Map<string, string>();
  for (const item of previous.retainedImages ?? []) {
    if (isEventBackgroundImage(item.url) && Date.parse(item.expiresAt) > now && !nextImages.has(item.url)) {
      retained.set(item.url, item.expiresAt);
    }
  }
  const expiresAt = new Date(now + 24 * 60 * 60 * 1000).toISOString();
  for (const url of assets(previous.draft)) {
    if (!nextImages.has(url)) retained.set(url, expiresAt);
  }
  return [...retained].map(([url, expiry]) => ({ url, expiresAt: expiry }))
    .sort((a, b) => Date.parse(b.expiresAt) - Date.parse(a.expiresAt)).slice(0, 2600);
}

/**
 * Deletes the objects behind these URLs, skipping any an invitation still
 * references. Best effort: a failed cleanup is logged rather than thrown, since
 * losing an orphaned image beats failing the save that exposed it.
 */
export async function discardImages(urls: string[]): Promise<void> {
  for (const url of new Set(urls)) {
    const key = objectKey(url);
    if (!key) continue;
    try {
      if (await isImageReferenced(url)) continue;
      // During migration, the same object can be referenced by its old direct
      // storage URL and its new app-route URL. Compare object keys as well as
      // literal URLs so rewriting a document never deletes the live image.
      const references = await listImageUrls();
      if (references.some((reference) => objectKey(reference) === key)) continue;
      await deleteImage(url);
    } catch (error) {
      console.error(`could not delete stored image ${url}`, error);
    }
  }
}
