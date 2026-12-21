import type { EnvelopeTemplateId } from '@/lib/types';

export const IMMERSIVE_IDS = [
  'immersive-imperial-vault', 'immersive-celestial-letter', 'immersive-secret-garden',
  'immersive-grand-theatre', 'immersive-crystal-chamber', 'immersive-japanese-puzzle',
] as const satisfies readonly EnvelopeTemplateId[];

export type ImmersiveId = typeof IMMERSIVE_IDS[number];
export type ScenePhase = 'idle' | 'opening' | 'opened';

export function isImmersiveId(id: EnvelopeTemplateId | undefined): id is ImmersiveId {
  return !!id && (IMMERSIVE_IDS as readonly string[]).includes(id);
}
