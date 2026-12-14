import type { GuestInfo } from './types';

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

function validHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname);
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
  const parking = optionalText(record, 'parking', TEXT_LIMITS.parking);
  const accessibility = optionalText(record, 'accessibility', TEXT_LIMITS.accessibility);
  if ([giftNote, registryUrl, registryImage, parking, accessibility].includes(null)) {
    return { ok: false, error: 'One of the guest details is too long or invalid.' };
  }
  if (registryUrl && !validHttpUrl(registryUrl)) {
    return { ok: false, error: 'Enter a valid http or https registry link.' };
  }
  if (registryImage && !IMAGE_DATA_URL.test(registryImage) && !validHttpUrl(registryImage)) {
    return { ok: false, error: 'Choose a valid registry image.' };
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
      ...(parking ? { parking } : {}),
      ...(accessibility ? { accessibility } : {}),
      ...(customDetails.length ? { customDetails } : {}),
    },
  };
}
