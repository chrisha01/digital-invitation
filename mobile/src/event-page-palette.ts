/** Native color equivalents of the published Event Page themes in lib/event-page-themes.ts. */
export type EventPagePalette = {
  background: string; surface: string; ink: string; muted: string; line: string; accent: string;
  motif: 'arch' | 'leaf' | 'wave' | 'spark' | 'heart';
};

type Swatch = [string, string, string, string, string, string, EventPagePalette['motif']];
const swatches: Record<string, Swatch> = {
  default: ['#f6f2ec', '#ffffff', '#211d18', '#665d53', '#e3dbcd', '#7a5c32', 'arch'],
  ivory: ['#e9ddc7', '#fffaf0', '#30261d', '#635345', '#d5c6ad', '#a17b45', 'arch'],
  sage: ['#c4d4bd', '#f5f8ef', '#243426', '#485b49', '#bdcdb7', '#658363', 'leaf'],
  rose: ['#e7c4c2', '#fff5f0', '#42282d', '#705059', '#dfbdb9', '#b46c78', 'heart'],
  ocean: ['#b5cfdb', '#f2f9fa', '#203442', '#48606c', '#b7cdd4', '#54849b', 'wave'],
  lavender: ['#d1c5e4', '#faf5ff', '#362b48', '#5f506f', '#cfc0de', '#8671a9', 'spark'],
  midnight: ['#161f31', '#242f43', '#f8f0df', '#c6c9d3', '#46536b', '#c4a36b', 'spark'],
  'spring-bloom': ['#d5e3c9', '#f7f9ed', '#304131', '#53614f', '#b8caae', '#648754', 'leaf'],
  'summer-coast': ['#b7dce1', '#f6fbf7', '#26434b', '#47616a', '#afcdd0', '#4b8793', 'wave'],
  'autumn-harvest': ['#d9a77d', '#fff5e8', '#483022', '#705445', '#d8b397', '#a75b31', 'leaf'],
  'winter-frost': ['#b7cadf', '#f6f9ff', '#25384f', '#4c6075', '#b5c8dd', '#577ca3', 'spark'],
  christmas: ['#9db69c', '#f6f6e9', '#263b30', '#4b6050', '#b1c4a9', '#507657', 'leaf'],
  halloween: ['#201b2b', '#31263a', '#fce6d2', '#d5b9b0', '#694c5e', '#e5a56e', 'spark'],
  thanksgiving: ['#d2a678', '#fff3df', '#4a3021', '#705442', '#d7b997', '#9d6534', 'leaf'],
  'new-year': ['#161b31', '#252d45', '#fff1cf', '#c9c5b9', '#48516c', '#e6c77c', 'spark'],
  valentine: ['#e6b2c2', '#fff3f2', '#512936', '#765360', '#dfb6c2', '#b65370', 'heart'],
  easter: ['#d4c7e4', '#fff8f0', '#433452', '#665673', '#d4c4df', '#9274ad', 'leaf'],
  'lunar-new-year': ['#edb393', '#fff1dd', '#602b24', '#805349', '#dcac91', '#a43b32', 'spark'],
  diwali: ['#31203e', '#422b4c', '#fff0cc', '#d7c3bf', '#71506a', '#e6b46a', 'spark'],
  eid: ['#b2d1c0', '#f4f8e9', '#294536', '#4c6555', '#bad1ba', '#56856b', 'spark'],
  fiesta: ['#e7ba99', '#fff6e6', '#493027', '#705449', '#dcbaa3', '#b05e3d', 'spark'],
  wedding: ['#d6c8b3', '#fffaf2', '#403329', '#655548', '#d5c4ae', '#a17a4b', 'arch'],
  birthday: ['#e2b8d5', '#fff6f6', '#503047', '#75536a', '#dfbed4', '#ad6095', 'spark'],
  'baby-shower': ['#bcdad0', '#f5fbf1', '#30433e', '#50645b', '#bed6ca', '#628e82', 'leaf'],
  christening: ['#c5d7e4', '#f8fbff', '#33455a', '#556779', '#c1d1df', '#6c89a7', 'wave'],
  graduation: ['#b6aed4', '#f8f4ff', '#382d50', '#594b70', '#c4b9da', '#76629f', 'spark'],
  anniversary: ['#c99eaa', '#fff2ef', '#492837', '#71505e', '#d9b4be', '#9a5068', 'heart'],
  engagement: ['#d9c9d9', '#fff8f1', '#453443', '#695665', '#d8c4d0', '#93709a', 'heart'],
};

export function eventPagePalette(theme?: string | null): EventPagePalette {
  const [background, surface, ink, muted, line, accent, motif] = swatches[theme ?? 'default'] ?? swatches.default;
  return { background, surface, ink, muted, line, accent, motif };
}
