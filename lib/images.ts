import { deleteImage, objectKey } from './storage';
import { isImageReferenced, listImageUrls } from './store';

type WithImages = {
  card?: { photo?: string | null; portrait?: string | null } | null;
  backdrop?: { image?: string | null } | null;
  event?: { guestInfo?: { registryImage?: string | null } | null } | null;
};

/** The image slots an invitation keeps an uploaded image in. */
export function imageUrls(invitation: WithImages | null): string[] {
  const candidates = [
    invitation?.card?.photo,
    invitation?.card?.portrait,
    invitation?.backdrop?.image,
    invitation?.event?.guestInfo?.registryImage,
  ];
  return candidates.filter((url): url is string => typeof url === 'string' && url.length > 0);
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
