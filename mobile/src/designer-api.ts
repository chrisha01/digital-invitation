import { fetchWithDeadline } from './fetch-with-deadline';
import { apiOrigin, ApiError } from './api';

export type Layer = {
  id?: string; name: string; text?: string; x: number; y: number; width: number;
  size: number; align: 'left' | 'center' | 'right'; visible?: boolean; color?: string;
  font?: string; weight?: number; italic?: boolean; uppercase?: boolean; tracking?: number; lineHeight?: number;
};
export type CardStyle = {
  background: string; ink: string; accent: string; motif: string | null;
  border: 'none' | 'rule' | 'double' | 'frame'; borderColor: string;
  layers?: Layer[]; photo?: string | null; portrait?: string | null; photoOpacity?: number;
  portraitShape?: 'circle' | 'arch' | 'oval' | 'soft'; portraitSize?: number;
  portraitX?: number; portraitY?: number;
  /** Client-only authenticated sources. Never sent in design updates. */
  photoSource?: { uri: string; headers: { Authorization: string }; cache: 'reload' };
  portraitSource?: { uri: string; headers: { Authorization: string }; cache: 'reload' };
};
export type EnvelopeStyle = {
  color: string; flap: string; texture: string; seal: string; sealColor: string;
  linerColor: string; linerColor2: string; linerPattern: string; stamp: string; stampColor: string;
  form?: string; templateId?: string; enabled?: boolean; showSealInitial?: boolean; font?: string;
  openAnimation?: string; returnAddress?: string;
};
export type SealStyle = 'none' | 'monogram' | 'rosette' | 'floral' | 'crest' | 'heart' | 'star';
export type EnvelopeOptions = Partial<Pick<EnvelopeStyle, 'enabled' | 'showSealInitial' | 'color' | 'flap' |
  'texture' | 'sealColor' | 'linerPattern' | 'linerColor' | 'linerColor2' | 'stamp' | 'stampColor' |
  'font' | 'openAnimation' | 'returnAddress'>> & { seal?: SealStyle };
export type BackdropStyle = { pattern: string; color1: string; color2: string;
  /** Client-only authenticated preview source. */
  imageSource?: { uri: string; headers: { Authorization: string }; cache: 'reload' };
};
export type EditableLayer = Required<Layer>;
export type CardOptions = Partial<Pick<CardStyle, 'background' | 'ink' | 'accent' | 'border' | 'borderColor' | 'motif'>> & { layers?: EditableLayer[]; drift?: string | null };
export type DesignOptions = { card?: CardOptions; backdrop?: Partial<BackdropStyle> & { removeImage?: boolean } };
export type Design = {
  slug: string; name: string; category: string; blurb: string; newTemplate?: boolean;
  card: CardStyle; envelope: EnvelopeStyle; heading: string; body: string; cardLayout?: string;
  backdrop: BackdropStyle; layers?: Layer[];
};
export type DesignState = {
  revision: string; designSlug: string; card: CardStyle; envelope: EnvelopeStyle; backdrop: BackdropStyle;
  hasPhoto?: boolean; hasPortrait?: boolean; hasBackdropImage?: boolean;
  previewAssets?: { photo: boolean; portrait: boolean; backdrop?: boolean };
};
type StateResponse = { design: DesignState; invitation: { id: string; title: string; host?: string } };
type DesignResponse = StateResponse;

function withAssetSources(result: DesignResponse, id: string, token: string): StateResponse {
  const base = apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/design/assets/';
  const source = (slot: 'photo' | 'portrait' | 'backdrop') => ({
    uri: base + slot, headers: { Authorization: 'Bearer ' + token }, cache: 'reload' as const,
  });
  return { ...result, design: { ...result.design, card: { ...result.design.card,
    ...(result.design.previewAssets?.photo ? { photoSource: source('photo') } : {}),
    ...(result.design.previewAssets?.portrait ? { portraitSource: source('portrait') } : {}),
  }, backdrop: { ...result.design.backdrop,
    ...(result.design.previewAssets?.backdrop ? { imageSource: source('backdrop') } : {}),
  } } };
}

async function call<T>(path: string, token: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetchWithDeadline(apiOrigin() + path, {
      method: body === undefined ? 'GET' : 'PATCH',
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not reach Gatherly. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok) throw new ApiError(data?.error || 'Could not load the designer.', response.status);
  if (!data) throw new Error('Gatherly returned an unexpected response.');
  return data;
}

const path = (id: string) => '/api/mobile/invitations/' + encodeURIComponent(id) + '/design';
export const designerApi = {
  catalog: (token: string, signal?: AbortSignal) => call<{ designs: Design[] }>('/api/mobile/designs', token, undefined, signal),
  current: async (id: string, token: string, signal?: AbortSignal) =>
    withAssetSources(await call<DesignResponse>(path(id), token, undefined, signal), id, token),
  apply: async (id: string, token: string, designSlug: string, revision: string, envelope?: EnvelopeOptions, options?: DesignOptions) =>
    withAssetSources(await call<DesignResponse>(path(id), token, { designSlug, revision, ...(envelope ? { envelope } : {}), ...options }), id, token),
};
