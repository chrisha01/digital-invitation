import { ENVELOPE_ANIMATIONS } from './envelope-animations';
import { FONTS } from './fonts';
import type { BackdropPattern, Card, Envelope, Invitation, TextLayer } from './types';

export class InvalidMobileDesignSettings extends Error {}
const fail = (): never => { throw new InvalidMobileDesignSettings('Invalid design settings.'); };
const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail();
  return value as Record<string, unknown>;
};
function keys(value: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(value).some((key) => !allowed.includes(key))) fail();
}
function string(value: unknown, max: number) {
  if (typeof value !== 'string' || value.length > max) return fail();
  return value;
}
function color(value: unknown) {
  const result = string(value, 7);
  if (!/^#[\da-f]{6}$/i.test(result)) return fail();
  return result;
}
function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  if (typeof value !== 'string' || !choices.includes(value as T)) return fail();
  return value as T;
}
function number(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return fail();
  return value;
}
function boolean(value: unknown) {
  if (typeof value !== 'boolean') return fail();
  return value;
}

/** Limit streamed input before decoding, including when Content-Length is absent. */
export async function readMobileDesignBody(request: Request): Promise<unknown> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 192 * 1024) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch { return null; }
  finally { reader.releaseLock(); }
}

const motifs = ['arch', 'trellis', 'deco', 'rule', 'terrazzo', 'bloom', 'frame', 'sun',
  'balloons', 'bunting', 'candles', 'stars', 'rings', 'mobile', 'fir', 'tree', 'forest',
  'fireworks', 'tassel', 'coupe', 'branch', 'wheat', 'key', 'dove', 'hearts'] as const;
const patterns = ['plain', 'paper', 'linen', 'gradient', 'confetti', 'sunburst', 'botanical',
  'stars', 'marble', 'gingham', 'arches', 'ribbons'] as const satisfies readonly BackdropPattern[];
const seals = ['none', 'monogram', 'rosette', 'floral', 'crest', 'heart', 'star'] as const;
const liners = ['none', 'solid', 'stripe', 'dots', 'scallop', 'bloom', 'herringbone',
  'gingham', 'stars', 'vine', 'waves', 'marble'] as const;
const textures = ['smooth', 'laid', 'grain', 'cotton', 'linen', 'hammered', 'speckled', 'vellum'] as const;
const stamps = ['none', 'arch', 'bloom', 'deco', 'field', 'initial', 'balloon', 'candle', 'star'] as const;

const templateMotions: Record<string, string> = {
  'bunny-unfurl': 'bunny-post', 'picnic-unpack': 'picnic-pocket', 'party-pop': 'party-pop-carton',
  'seed-sprout': 'little-sprout-packet', 'starburst-fold': 'star-mail', 'heirloom-turn': 'heirloom-folio',
  'veil-slip': 'silk-veil', 'grand-open': 'grand-affair', 'garden-doors': 'secret-garden',
  'letter-unfold': 'postmark-letter', 'sculpture-release': 'sculpture-lock',
  'celestial-turn': 'celestial-aperture', 'theatre-rise': 'wonderland-theatre',
  'origami-unfold': 'origami-star', 'lace-unveil': 'epoque-lace',
};

function font(value: unknown, legacy: string[]) {
  const result = string(value, 250);
  if (!FONTS.some((entry) => entry.stack === result) && !legacy.includes(result)) return fail();
  return result;
}

function parseLayers(value: unknown, previous: TextLayer[]): TextLayer[] {
  if (!Array.isArray(value) || value.length > 40) return fail();
  const ids = new Set<string>();
  return value.map((raw) => {
    const layer = record(raw);
    keys(layer, ['id', 'name', 'text', 'font', 'size', 'color', 'weight', 'italic', 'uppercase',
      'tracking', 'lineHeight', 'align', 'x', 'y', 'width', 'visible']);
    const id = string(layer.id, 100);
    if (!/^[\w-]+$/.test(id) || ids.has(id)) return fail();
    ids.add(id);
    const old = previous.find((item) => item.id === id);
    const weight = number(layer.weight, 100, 900);
    if (!Number.isInteger(weight)) return fail();
    return {
      id,
      name: old && layer.name === old.name ? old.name : string(layer.name, 120),
      text: old && layer.text === old.text ? old.text : string(layer.text, 1000),
      font: font(layer.font, previous.map((item) => item.font)),
      size: number(layer.size, .5, 46),
      color: old && layer.color === old.color ? old.color : color(layer.color),
      weight, italic: boolean(layer.italic), uppercase: boolean(layer.uppercase),
      tracking: number(layer.tracking, -.2, 1), lineHeight: number(layer.lineHeight, .8, 3),
      align: choice(layer.align, ['left', 'center', 'right'] as const),
      x: number(layer.x, -30, 100), y: number(layer.y, -5, 99),
      width: number(layer.width, 5, 130), visible: boolean(layer.visible),
    };
  });
}

/** Apply only editable artwork fields to the locked invitation. Asset URLs,
 * ownership, event details and RSVP data never come from this request. */
export function applyMobileDesignSettings(invitation: Invitation, input: Record<string, unknown>) {
  keys(input, ['designSlug', 'envelope', 'card', 'backdrop']);
  if (input.card !== undefined) {
    const data = record(input.card);
    keys(data, ['background', 'ink', 'accent', 'border', 'borderColor', 'motif', 'drift', 'layers']);
    const card: Card = { ...invitation.card };
    for (const key of ['background', 'ink', 'accent', 'borderColor'] as const) {
      if (data[key] !== undefined) card[key] = color(data[key]);
    }
    if (data.border !== undefined) card.border = choice(data.border, ['none', 'rule', 'double', 'frame'] as const);
    if (data.motif !== undefined) card.motif = data.motif === null ? null : choice(data.motif, motifs);
    if (data.drift !== undefined) card.drift = data.drift === null ? null :
      choice(data.drift, ['leaves', 'petals', 'confetti', 'sparkle', 'motes', 'snow'] as const);
    if (data.layers !== undefined) card.layers = parseLayers(data.layers, card.layers);
    invitation.card = card;
  }
  if (input.envelope !== undefined) {
    const data = record(input.envelope);
    keys(data, ['enabled', 'showSealInitial', 'seal', 'color', 'flap', 'texture', 'sealColor',
      'linerPattern', 'linerColor', 'linerColor2', 'stamp', 'stampColor', 'font', 'openAnimation', 'returnAddress']);
    const env: Envelope = { ...invitation.envelope };
    for (const key of ['color', 'sealColor', 'linerColor', 'linerColor2', 'stampColor'] as const) {
      if (data[key] !== undefined) env[key] = color(data[key]);
    }
    if (data.enabled !== undefined) env.enabled = boolean(data.enabled);
    if (data.showSealInitial !== undefined) env.showSealInitial = boolean(data.showSealInitial);
    if (data.seal !== undefined) env.seal = choice(data.seal, seals);
    if (data.flap !== undefined) env.flap = choice(data.flap, ['pointed', 'rounded', 'flat'] as const);
    if (data.texture !== undefined) env.texture = choice(data.texture, textures);
    if (data.linerPattern !== undefined) env.linerPattern = choice(data.linerPattern, liners);
    if (data.stamp !== undefined) env.stamp = choice(data.stamp, stamps);
    if (data.font !== undefined) env.font = font(data.font, [env.font, ...invitation.card.layers.map((item) => item.font)]);
    if (data.returnAddress !== undefined) env.returnAddress = string(data.returnAddress, 300);
    if (data.openAnimation !== undefined) {
      const motion = ENVELOPE_ANIMATIONS.find((item) => item.id === data.openAnimation)?.id;
      if (!motion || (templateMotions[motion] && templateMotions[motion] !== env.templateId && motion !== env.openAnimation)) return fail();
      env.openAnimation = motion;
    }
    invitation.envelope = env;
  }
  if (input.backdrop !== undefined) {
    const data = record(input.backdrop);
    keys(data, ['pattern', 'color1', 'color2', 'removeImage']);
    const backdrop = { ...invitation.backdrop };
    if (data.pattern !== undefined) backdrop.pattern = choice(data.pattern, patterns);
    if (data.color1 !== undefined) backdrop.color1 = color(data.color1);
    if (data.color2 !== undefined) backdrop.color2 = color(data.color2);
    if (data.removeImage !== undefined && boolean(data.removeImage)) backdrop.image = null;
    if (backdrop.image && (data.pattern !== undefined || data.color1 !== undefined || data.color2 !== undefined)) {
      throw new InvalidMobileDesignSettings('Remove the uploaded backdrop before changing its pattern or colors.');
    }
    invitation.backdrop = backdrop;
  }
}
