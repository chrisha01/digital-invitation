import type { CSSProperties } from 'react';

export const EVENT_PAGE_LAYOUT_OPTIONS = [
  { value: 'editorial', label: 'Editorial', description: 'A wide cover and a clear reading column.' },
  { value: 'compact', label: 'Compact', description: 'A smaller cover and closely spaced details.' },
  { value: 'centered', label: 'Centered', description: 'A centered introduction with a generous cover.' },
  { value: 'magazine', label: 'Magazine', description: 'A bold cover with a layered title panel.' },
  { value: 'split', label: 'Split cover', description: 'A side-by-side cover and introduction on wide screens.' },
  { value: 'timeline', label: 'Timeline', description: 'A linear reading flow with a prominent schedule.' },
  { value: 'framed', label: 'Framed', description: 'A bordered stationery composition.' },
] as const;

export const EVENT_PAGE_FONT_OPTIONS = [
  { value: 'inherit', label: 'Invitation font', description: 'Keep the invitation heading font.' },
  { value: 'editorial', label: 'Editorial', description: 'Cormorant Garamond with Inter.' },
  { value: 'classic', label: 'Classic', description: 'Libre Baskerville with Lora.' },
  { value: 'modern', label: 'Modern', description: 'Inter for clean, contemporary lettering.' },
  { value: 'romantic', label: 'Romantic', description: 'Parisienne with Lora.' },
  { value: 'literary', label: 'Literary', description: 'EB Garamond with Lora.' },
  { value: 'fashion', label: 'Fashion', description: 'Bodoni Moda with Inter.' },
  { value: 'warm', label: 'Warm', description: 'Fraunces with Inter.' },
  { value: 'signature', label: 'Signature', description: 'Allura with Lora.' },
] as const;

export type EventPageLayout = typeof EVENT_PAGE_LAYOUT_OPTIONS[number]['value'];
export type EventPageFont = typeof EVENT_PAGE_FONT_OPTIONS[number]['value'];

export const EVENT_PAGE_BODY_FONT_OPTIONS = [
  { value: 'auto', label: 'Match heading', description: 'Use the body font paired with the heading.' },
  { value: 'inter', label: 'Inter', description: 'Clean sans serif.' },
  { value: 'lora', label: 'Lora', description: 'Readable contemporary serif.' },
  { value: 'garamond', label: 'EB Garamond', description: 'Traditional book serif.' },
  { value: 'baskerville', label: 'Libre Baskerville', description: 'Classic, clear serif.' },
] as const;
export type EventPageBodyFont = typeof EVENT_PAGE_BODY_FONT_OPTIONS[number]['value'];

const BODY_FONTS: Record<Exclude<EventPageBodyFont, 'auto'>, string> = {
  inter: 'Inter, Arial, sans-serif', lora: 'Lora, Georgia, serif',
  garamond: '"EB Garamond", Georgia, serif', baskerville: '"Libre Baskerville", Georgia, serif',
};

const FONT_PAIRS: Record<Exclude<EventPageFont, 'inherit'>, readonly [string, string]> = {
  editorial: ['"Cormorant Garamond", Georgia, serif', 'Inter, Arial, sans-serif'],
  classic: ['"Libre Baskerville", Georgia, serif', 'Lora, Georgia, serif'],
  modern: ['Inter, Arial, sans-serif', 'Inter, Arial, sans-serif'],
  romantic: ['Parisienne, cursive', 'Lora, Georgia, serif'],
  literary: ['"EB Garamond", Georgia, serif', 'Lora, Georgia, serif'],
  fashion: ['"Bodoni Moda", Georgia, serif', 'Inter, Arial, sans-serif'],
  warm: ['Fraunces, Georgia, serif', 'Inter, Arial, sans-serif'],
  signature: ['Allura, cursive', 'Lora, Georgia, serif'],
};

export function eventPageFontStyle(font: EventPageFont | undefined, inheritedHeadingFont: string, bodyFont?: EventPageBodyFont): CSSProperties {
  const pair = font && font !== 'inherit' ? FONT_PAIRS[font] : undefined;
  return {
    '--event-heading-font': pair?.[0] ?? (inheritedHeadingFont || 'Georgia, serif'),
    '--event-body-font': (bodyFont && bodyFont !== 'auto' ? BODY_FONTS[bodyFont] : undefined) ?? pair?.[1] ?? 'var(--font-ui, Arial, sans-serif)',
  } as CSSProperties;
}

export function isScriptEventHeading(font: EventPageFont | undefined, inheritedHeadingFont: string) {
  return font === 'romantic' || font === 'signature' ||
    ((!font || font === 'inherit') && /(?:Great Vibes|Caveat|Parisienne|Allura|Satisfy|cursive)/i.test(inheritedHeadingFont));
}
