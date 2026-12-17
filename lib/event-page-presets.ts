import type { EventPageBackground, EventPageConfig } from './event-page';
import type { EventPageBodyFont, EventPageFont, EventPageLayout } from './event-page-appearance';

type Preset = {
  id: string; label: string; description: string; layout: EventPageLayout;
  font: EventPageFont; bodyFont: EventPageBodyFont; background: EventPageBackground;
  cover: 'theme' | 'garden';
};

/** Styling only. Applying a preset preserves event content, visibility and access settings. */
export const EVENT_PAGE_PRESETS: readonly Preset[] = [
  { id: 'wedding', label: 'Wedding', description: 'Soft garden stationery', layout: 'framed', font: 'romantic', bodyFont: 'lora', background: 'wedding', cover: 'garden' },
  { id: 'birthday', label: 'Birthday', description: 'Bright and celebratory', layout: 'magazine', font: 'warm', bodyFont: 'inter', background: 'birthday', cover: 'theme' },
  { id: 'corporate', label: 'Corporate', description: 'Clean and professional', layout: 'split', font: 'modern', bodyFont: 'inter', background: 'ocean', cover: 'theme' },
  { id: 'christening', label: 'Christening', description: 'Quiet, delicate details', layout: 'centered', font: 'classic', bodyFont: 'lora', background: 'ivory', cover: 'theme' },
  { id: 'reunion', label: 'Reunion', description: 'Warm, familiar reading style', layout: 'editorial', font: 'literary', bodyFont: 'lora', background: 'autumn-harvest', cover: 'theme' },
  { id: 'graduation', label: 'Graduation', description: 'A structured event program', layout: 'timeline', font: 'fashion', bodyFont: 'inter', background: 'midnight', cover: 'theme' },
  { id: 'holiday', label: 'Holiday', description: 'Seasonal and festive', layout: 'magazine', font: 'editorial', bodyFont: 'inter', background: 'christmas', cover: 'theme' },
  { id: 'garden', label: 'Garden party', description: 'Botanical and relaxed', layout: 'split', font: 'warm', bodyFont: 'lora', background: 'spring-bloom', cover: 'garden' },
];

export function applyEventPagePreset(config: EventPageConfig, id: string): EventPageConfig {
  const preset = EVENT_PAGE_PRESETS.find(item => item.id === id);
  if (!preset) return config;
  const { layout, font, bodyFont, background, cover } = preset;
  return { ...config, layout, font, bodyFont, background, cover };
}
