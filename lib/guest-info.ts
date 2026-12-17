import type { GuestInfo } from './types';
import { isEventBackgroundImage } from './event-page';

const TEXT_LIMITS = {
  giftNote: 500,
  parking: 500,
  accessibility: 500,
  registryUrl: 2048,
  registryImage: 5_000_000,
  customDetails: 5,
  customId: 80,
  customLabel: 60,
  customValue: 500,
} as const;
const IMAGE_DATA_URL = /^data:image\/(?:jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]*={0,2}$/i;

export type GuestInfoParseResult =
  | { ok: true; value: GuestInfo }
  | { ok: false; error: string };

function optionalText(
  record: Record<string, unknown>,
  key: string,
  max: number,
): string | undefined | null {
  const value = record[key];
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || value.length > max) return null;
  return value.trim() || undefined;
}

export function validGiftUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname) &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Validate optional guest-facing event details received from create or edit APIs. */
export function parseGuestInfo(input: unknown): GuestInfoParseResult {
  if (input === undefined || input === null) return { ok: true, value: {} };
  if (typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Enter valid guest information.' };
  }

  const record = input as Record<string, unknown>;
  const giftNote = optionalText(record, 'giftNote', TEXT_LIMITS.giftNote);
  const registryUrl = optionalText(record, 'registryUrl', TEXT_LIMITS.registryUrl);
  const registryImage = optionalText(record, 'registryImage', TEXT_LIMITS.registryImage);
  const registryTitle = optionalText(record, 'registryTitle', 100);
  const registrySiteName = optionalText(record, 'registrySiteName', 80);
  const parking = optionalText(record, 'parking', TEXT_LIMITS.parking);
  const accessibility = optionalText(record, 'accessibility', TEXT_LIMITS.accessibility);
  if ([giftNote, registryUrl, registryImage, registryTitle, registrySiteName, parking, accessibility].includes(null)) {
    return { ok: false, error: 'One of the guest details is too long or invalid.' };
  }
  if (registryUrl && !validGiftUrl(registryUrl)) {
    return { ok: false, error: 'Enter a valid http or https registry link.' };
  }
  if (registryImage && !IMAGE_DATA_URL.test(registryImage) && !isEventBackgroundImage(registryImage) && !validGiftUrl(registryImage)) {
    return { ok: false, error: 'Choose a valid registry image.' };
  }

  const giftInput = record.gifts;
  if (giftInput !== undefined && giftInput !== null && (!Array.isArray(giftInput) || giftInput.length > 12)) {
    return { ok: false, error: 'Add up to 12 gift links.' };
  }
  const gifts: NonNullable<GuestInfo['gifts']> = [];
  let inlineBytes = 0;
  for (const item of giftInput ?? []) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'Enter valid gift details.' };
    }
    const gift = item as Record<string, unknown>;
    const id = optionalText(gift, 'id', 80);
    const url = optionalText(gift, 'url', 2048);
    const title = optionalText(gift, 'title', 100);
    const siteName = optionalText(gift, 'siteName', 80);
    const image = optionalText(gift, 'image', 5_000_000);
    const note = optionalText(gift, 'note', 500);
    const quantity = gift.quantity;
    const priority = gift.priority;
    if (!id || !/^[A-Za-z0-9_-]{1,80}$/.test(id) || gifts.some(item => item.id === id) ||
        url === null || title === null || siteName === null || image === null || note === null ||
        (quantity !== undefined && (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 99)) ||
        (priority !== undefined && priority !== 'favorite' && priority !== 'normal')) {
      return { ok: false, error: 'Check the gift details and quantity.' };
    }
    // Keep unfinished URL input in drafts. Guest projections expose valid links only.
    if (image && !isEventBackgroundImage(image) && !IMAGE_DATA_URL.test(image) && image !== registryImage) {
      return { ok: false, error: 'Choose a valid gift photo.' };
    }
    if (image?.startsWith('data:')) inlineBytes += image.length;
    if (inlineBytes > 10_000_000) return { ok: false, error: 'Gift photos are too large.' };
    gifts.push({ id, url: url ?? '', ...(title ? { title } : {}), ...(siteName ? { siteName } : {}),
      ...(image ? { image } : {}), ...(note ? { note } : {}),
      ...(quantity !== undefined ? { quantity: quantity as number } : {}),
      ...(priority ? { priority: priority as 'favorite' | 'normal' } : {}) });
  }

  const customInput = record.customDetails;
  if (customInput !== undefined && customInput !== null && !Array.isArray(customInput)) {
    return { ok: false, error: 'Enter valid custom guest details.' };
  }
  if ((customInput?.length ?? 0) > TEXT_LIMITS.customDetails) {
    return { ok: false, error: `Add up to ${TEXT_LIMITS.customDetails} custom details.` };
  }
  const customDetails: NonNullable<GuestInfo['customDetails']> = [];
  for (const item of customInput ?? []) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'Enter valid custom guest details.' };
    }
    const detail = item as Record<string, unknown>;
    const id = optionalText(detail, 'id', TEXT_LIMITS.customId);
    const label = optionalText(detail, 'label', TEXT_LIMITS.customLabel);
    const value = optionalText(detail, 'value', TEXT_LIMITS.customValue);
    if (id === null || label === null || value === null) {
      return { ok: false, error: 'A custom guest detail is too long.' };
    }
    if (id && label && value) customDetails.push({ id, label, value });
  }

  return {
    ok: true,
    value: {
      ...(giftNote ? { giftNote } : {}),
      ...(registryUrl ? { registryUrl } : {}),
      ...(registryImage ? { registryImage } : {}),
      ...(registryTitle ? { registryTitle } : {}),
      ...(registrySiteName ? { registrySiteName } : {}),
      ...(Array.isArray(giftInput) ? { gifts } : {}),
      ...(parking ? { parking } : {}),
      ...(accessibility ? { accessibility } : {}),
      ...(customDetails.length ? { customDetails } : {}),
    },
  };
}
