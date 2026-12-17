/** Small, repeatable line illustrations for the occasion backgrounds. */
const radial = (shape: string, count: number) => Array.from({ length: count }, (_, i) =>
  `<g transform="rotate(${i * 360 / count} 24 24)">${shape}</g>`).join('');

const flower = `<circle cx="24" cy="24" r="4"/>${radial('<path d="M22 19Q15 9 24 5Q33 9 26 19"/>', 6)}`;
const snow = radial('<path d="M24 24V4m0 9-6-5m6 5 6-5"/>', 6);
const burst = `<circle cx="24" cy="24" r="2"/>${radial('<path d="M24 17V5m-4 9 4 3 4-3"/>', 8)}`;
const heart = '<path d="M24 41C18 34 5 27 5 16 5 5 19 3 24 15 29 3 43 5 43 16c0 11-13 18-19 25Z"/>';
const leaf = '<path d="M8 39Q5 12 39 7q2 31-31 32Zm0 0L33 14M16 31l-2-12m10 4 12-2"/>';
const motifs = {
  spring: flower,
  summer: `<circle cx="24" cy="24" r="9"/>${radial('<path d="M24 11V4"/>', 12)}`,
  autumn: leaf,
  winter: snow,
  christmas: '<path d="M24 4 12 19h7L8 32h11v10h10V32h11L29 19h7L24 4Z M16 23l8 4 10-5"/>',
  halloween: '<path d="M23 13q-5-9 4-11l2 3q-6 2-4 8M24 15Q13 7 8 19q-7 15 9 21 7 4 14-1 13-8 8-21-5-12-16-3Zm-3 0q-9 13-3 24m9-24q9 13 3 24"/>',
  thanksgiving: '<path d="M11 43 34 6M20 29q-11 0-10-9 9 0 13 5m1-6q-8-1-7-9 8 1 10 5m-4 10q10 1 13-8-9-1-12 4m4-8q10 0 13-8-9 0-11 5"/>',
  newYear: burst,
  valentine: heart,
  easter: '<path d="M24 4C15 4 7 21 7 30a17 17 0 0 0 34 0C41 21 33 4 24 4ZM9 24l5 4 5-4 5 4 5-4 5 4 5-4M10 34q14 6 28 0"/>',
  lunar: '<path d="M17 8h14m-7 0V3m-10 9q-9 11 0 22l5 4h10l5-4q9-11 0-22l-5-4H19Zm5-4q-8 15 0 30m10-30q8 15 0 30m-5 0v8m-4-5h8"/>',
  diwali: '<path d="M5 30q19 5 38 0-4 12-19 13Q9 42 5 30Zm19-3q-9-7 0-16 8-8 5-9 12 15-1 24m-4 1q-3-5 2-9"/>',
  eid: '<path d="M31 5A19 19 0 1 0 43 34 17 17 0 0 1 31 5Z M37 7l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1Z"/>',
  fiesta: '<path d="M2 8q22 10 44 0M7 11l1 17 11-13m3 1 3 16 9-17m3-2 4 14 6-17M11 17l4 2m13 2 3 1m9-5 3 1"/>',
  wedding: '<circle cx="17" cy="27" r="12"/><circle cx="32" cy="27" r="12"/><path d="m12 13 5-6 5 6-5 5-5-5Zm0 0h10"/>',
  birthday: '<path d="M6 25h36v16H6zM6 30q4 5 8 0 4 5 8 0 4 5 8 0 4 5 8 0 2 3 4 0M14 25v-9m10 9V13m10 12v-9M14 13q-4-3 0-7 4 4 0 7Zm10-3q-4-3 0-7 4 4 0 7Zm10 3q-4-3 0-7 4 4 0 7Z"/>',
  baby: '<path d="M6 22h33q-1 15-16 15Q9 37 6 22Zm0 0Q8 6 24 5l3 17M39 22l4-7h4M16 37l-4 4m19-4 4 4"/><circle cx="12" cy="42" r="3"/><circle cx="35" cy="42" r="3"/>',
  christening: '<path d="M24 41Q4 34 5 18 8 9 15 11q4-9 9-7 7-2 10 7 8-2 10 7 1 16-20 23ZM24 40V9m0 31L13 16m11 24 12-24M24 40 8 25m16 15 16-15"/>',
  graduation: '<path d="m3 18 21-10 21 10-21 10L3 18Zm9 5v11q12 9 24 0V23m8-4v15m-2 0h4l1 6h-6l1-6Z"/>',
  anniversary: '<path d="M24 24q-9-15-17-8-7 8 0 16 8 7 17-8 9-15 17-8 7 8 0 16-8 7-17-8Z"/><path d="m20 9 4-5 4 5m-4-5v9"/>',
  engagement: '<circle cx="24" cy="30" r="13"/><path d="m16 12 8-8 8 8-8 8-8-8Zm0 0h16m-8-8-3 8 3 8 3-8-3-8"/>',
};

export type OccasionMotif = keyof typeof motifs;

export function occasionArtwork(motif: OccasionMotif, color: string): string {
  const art = motifs[motif];
  return `<g fill="none" stroke="${color}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" opacity=".24">
    <g transform="translate(10 9) scale(1.35)">${art}</g>
    <g transform="translate(91 87) rotate(12 12 12) scale(.62)">${art}</g>
    <path d="M82 25v8m-4-4h8M28 105v7m-3.5-3.5h7" stroke-width="1"/>
    <circle cx="94" cy="52" r="1.3"/><circle cx="57" cy="92" r="1.3"/>
  </g>`;
}
