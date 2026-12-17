import type { CSSProperties } from 'react';
import { backgroundImageControls, isEventBackgroundImage, type CustomEventBackground, type EventPageBackground } from './event-page';
import { occasionArtwork, type OccasionMotif } from './event-page-occasion-art';

type Palette = {
  label: string; background: string; surface: string; ink: string; muted: string;
  line: string; accent: string; link: string; pattern: string;
};

function repeatPattern(size: number, artwork: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${artwork}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function occasion(label: string, motif: OccasionMotif, light: string, base: string, surface: string, ink: string, accent: string): Palette {
  return {
    label, background: `radial-gradient(ellipse at 12% 0%, ${light}, transparent 62%), ${base}`,
    surface, ink, accent, link: ink,
    muted: `color-mix(in srgb, ${ink} 78%, ${surface})`,
    line: `color-mix(in srgb, ${accent} 30%, ${surface})`,
    pattern: repeatPattern(144, occasionArtwork(motif, accent)),
  };
}

/** Curated page palettes. Cover artwork remains independently selectable. */
export const EVENT_PAGE_THEMES: Record<Exclude<EventPageBackground, 'default' | 'custom'>, Palette> = {
  ivory: {
    label: 'Parchment', background: 'radial-gradient(ellipse at 15% 0%, #fff9e9, transparent 62%), #e9ddc7',
    surface: '#fffaf0', ink: '#30261d', muted: '#635345', line: '#d5c6ad', accent: '#a17b45', link: '#765322',
    pattern: repeatPattern(8, '<path d="M0 8L8 0" stroke="#8d704e" stroke-opacity=".1" stroke-width=".6"/>'),
  },
  sage: {
    label: 'Sage garden', background: 'radial-gradient(ellipse at 10% 0%, #e4eddb, transparent 62%), #c4d4bd',
    surface: '#f5f8ef', ink: '#243426', muted: '#485b49', line: '#bdcdb7', accent: '#658363', link: '#365a38',
    pattern: repeatPattern(84, '<g fill="none" stroke="#496a4c" stroke-opacity=".16" stroke-width="1"><path d="M16 68Q36 44 56 14M32 48Q14 43 18 29Q34 29 37 42M44 32Q43 15 59 11Q62 26 48 32M25 58Q42 60 49 48Q35 44 25 58"/></g>'),
  },
  rose: {
    label: 'Rosewater', background: 'radial-gradient(ellipse at 12% 0%, #ffede7, transparent 62%), #e7c4c2',
    surface: '#fff5f0', ink: '#42282d', muted: '#705059', line: '#dfbdb9', accent: '#b46c78', link: '#873c50',
    pattern: repeatPattern(64, '<g fill="none" stroke="#a45e70" stroke-opacity=".14" stroke-width="1"><path d="M0 32Q16 8 32 32T64 32M0 40Q16 16 32 40T64 40M0 48Q16 24 32 48T64 48"/></g>'),
  },
  ocean: {
    label: 'Coastal blue', background: 'radial-gradient(ellipse at 10% 0%, #e3f2f5, transparent 62%), #b5cfdb',
    surface: '#f2f9fa', ink: '#203442', muted: '#48606c', line: '#b7cdd4', accent: '#54849b', link: '#285f78',
    pattern: repeatPattern(80, '<g fill="none" stroke="#477c94" stroke-opacity=".15" stroke-width="1"><path d="M0 20Q20 6 40 20T80 20M0 40Q20 26 40 40T80 40M0 60Q20 46 40 60T80 60"/></g>'),
  },
  lavender: {
    label: 'Lavender mist', background: 'radial-gradient(ellipse at 12% 0%, #f1eafa, transparent 62%), #d1c5e4',
    surface: '#faf5ff', ink: '#362b48', muted: '#5f506f', line: '#cfc0de', accent: '#8671a9', link: '#63488b',
    pattern: repeatPattern(48, '<g fill="#735a98" fill-opacity=".18"><circle cx="12" cy="12" r="1.4"/><circle cx="36" cy="36" r="1.4"/></g>'),
  },
  midnight: {
    label: 'Midnight', background: 'radial-gradient(ellipse at 15% 0%, #303d58, transparent 62%), #161f31',
    surface: '#242f43', ink: '#f8f0df', muted: '#c6c9d3', line: '#46536b', accent: '#c4a36b', link: '#e3c58c',
    pattern: repeatPattern(92, '<g fill="#e4c78f" fill-opacity=".26"><path d="M20 12l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM67 55l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/><circle cx="48" cy="31" r="1"/></g>'),
  },
  'spring-bloom': occasion('Spring bloom', 'spring', '#f8f2dd', '#d5e3c9', '#f7f9ed', '#304131', '#648754'),
  'summer-coast': occasion('Summer coast', 'summer', '#fff0c8', '#b7dce1', '#f6fbf7', '#26434b', '#4b8793'),
  'autumn-harvest': occasion('Autumn harvest', 'autumn', '#fbe7c9', '#d9a77d', '#fff5e8', '#483022', '#a75b31'),
  'winter-frost': occasion('Winter frost', 'winter', '#f1f7ff', '#b7cadf', '#f6f9ff', '#25384f', '#577ca3'),
  christmas: occasion('Christmas', 'christmas', '#e9f0da', '#9db69c', '#f6f6e9', '#263b30', '#507657'),
  halloween: occasion('Halloween', 'halloween', '#41324b', '#201b2b', '#31263a', '#fce6d2', '#e5a56e'),
  thanksgiving: occasion('Thanksgiving', 'thanksgiving', '#fbe9c9', '#d2a678', '#fff3df', '#4a3021', '#9d6534'),
  'new-year': occasion('New Year', 'newYear', '#343d59', '#161b31', '#252d45', '#fff1cf', '#e6c77c'),
  valentine: occasion('Valentine’s Day', 'valentine', '#ffe7e7', '#e6b2c2', '#fff3f2', '#512936', '#b65370'),
  easter: occasion('Easter', 'easter', '#fff4d6', '#d4c7e4', '#fff8f0', '#433452', '#9274ad'),
  'lunar-new-year': occasion('Lunar New Year', 'lunar', '#ffe6bb', '#edb393', '#fff1dd', '#602b24', '#a43b32'),
  diwali: occasion('Diwali', 'diwali', '#704165', '#31203e', '#422b4c', '#fff0cc', '#e6b46a'),
  eid: occasion('Eid', 'eid', '#e3f2df', '#b2d1c0', '#f4f8e9', '#294536', '#56856b'),
  fiesta: occasion('Fiesta', 'fiesta', '#fff1cc', '#e7ba99', '#fff6e6', '#493027', '#b05e3d'),
  wedding: occasion('Wedding', 'wedding', '#fff7e7', '#d6c8b3', '#fffaf2', '#403329', '#a17a4b'),
  birthday: occasion('Birthday', 'birthday', '#fff0d5', '#e2b8d5', '#fff6f6', '#503047', '#ad6095'),
  'baby-shower': occasion('Baby shower', 'baby', '#f8f0dd', '#bcdad0', '#f5fbf1', '#30433e', '#628e82'),
  christening: occasion('Christening', 'christening', '#f9f5e9', '#c5d7e4', '#f8fbff', '#33455a', '#6c89a7'),
  graduation: occasion('Graduation', 'graduation', '#e9e1f7', '#b6aed4', '#f8f4ff', '#382d50', '#76629f'),
  anniversary: occasion('Anniversary', 'anniversary', '#f7dedf', '#c99eaa', '#fff2ef', '#492837', '#9a5068'),
  engagement: occasion('Engagement', 'engagement', '#f7f0e0', '#d9c9d9', '#fff8f1', '#453443', '#93709a'),
};

export const EVENT_THEME_GROUPS = {
  Custom: ['custom'],
  Classic: ['default', 'ivory', 'sage', 'rose', 'ocean', 'lavender', 'midnight'],
  Seasons: ['spring-bloom', 'summer-coast', 'autumn-harvest', 'winter-frost'],
  Holidays: ['christmas', 'halloween', 'thanksgiving', 'new-year', 'valentine', 'easter', 'lunar-new-year', 'diwali', 'eid', 'fiesta'],
  Celebrations: ['wedding', 'engagement', 'birthday', 'baby-shower', 'christening', 'graduation', 'anniversary'],
} as const satisfies Record<string, readonly EventPageBackground[]>;
export type EventThemeGroup = keyof typeof EVENT_THEME_GROUPS;

export function eventThemeGroup(theme: EventPageBackground): EventThemeGroup {
  for (const group of Object.keys(EVENT_THEME_GROUPS) as EventThemeGroup[]) {
    if ((EVENT_THEME_GROUPS[group] as readonly EventPageBackground[]).includes(theme)) return group;
  }
  return 'Classic';
}

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}

export function eventPageThemeStyle(theme?: EventPageBackground, custom?: CustomEventBackground, imageOverride?: string): CSSProperties {
  if (!theme || theme === 'default') return {};
  if (theme === 'custom') {
    const color = custom && /^#[0-9a-f]{6}$/i.test(custom.color) ? custom.color : '#e9ddc7';
    const ink = relativeLuminance(color) > .179 ? '#000000' : '#ffffff';
    const surface = ink === '#000000' ? '#ffffff' : '#111111';
    const image = custom && isEventBackgroundImage(custom.image) ? (imageOverride ?? custom.image) : undefined;
    const controls = custom ? backgroundImageControls(custom) : { x: 50, y: 50, tint: 22 };
    const tint = Math.round(Math.max(0, Math.min(100, controls.tint)) * 255 / 100).toString(16).padStart(2, '0');
    return {
      '--event-page-background': color,
      '--event-page-pattern': image ? `linear-gradient(${color}${tint}, ${color}${tint}), url(${JSON.stringify(image)})` : 'none',
      '--event-page-background-size': custom?.fit === 'repeat' ? '100% 100%, 320px auto' : 'cover',
      '--event-page-background-position': custom?.fit === 'repeat' ? 'center, 0 0' : `center, ${controls.x}% ${controls.y}%`,
      '--paper': surface, '--surface': surface, '--ink': ink,
      '--muted': `color-mix(in srgb, ${ink} 80%, ${surface})`,
      '--line': `color-mix(in srgb, ${ink} 22%, ${surface})`,
      '--accent-text': ink, '--event-accent': ink,
    } as CSSProperties;
  }
  const p = EVENT_PAGE_THEMES[theme];
  if (!p) return {};
  return {
    '--event-page-background': p.background, '--event-page-pattern': p.pattern, '--paper': p.surface, '--surface': p.surface,
    '--ink': p.ink, '--muted': p.muted, '--line': p.line, '--accent-text': p.link,
    '--event-accent': p.accent,
  } as CSSProperties;
}
