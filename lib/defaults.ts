import { defaultBackdrop, defaultCard, defaultEnvelope, getDesign, type Design } from './designs';
import type { CardLayout, Invitation, TextLayer } from './types';

export function newId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

function layer(partial: Partial<TextLayer> & { name: string; text: string }): TextLayer {
  return {
    id: newId('layer'),
    font: '"Jost", "Helvetica Neue", Arial, sans-serif',
    size: 3,
    color: '#2c2620',
    weight: 400,
    italic: false,
    uppercase: false,
    tracking: 0,
    lineHeight: 1.35,
    align: 'center',
    x: 10,
    y: 20,
    width: 80,
    visible: true,
    ...partial,
  };
}

/** Ten days before the event, to the minute, for the RSVP deadline. */
function deadlineBefore(startsAt: string): string {
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return '2027-09-01T23:59';
  date.setDate(date.getDate() - 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T23:59`;
}

export function sampleLayers(design: Design): TextLayer[] {
  const ink = design.card.ink;
  const s = design.sample;
  const layers = [
    layer({
      name: 'Eyebrow',
      text: s?.eyebrow ?? 'Please join us',
      font: design.body,
      size: 2.3,
      color: ink,
      uppercase: true,
      tracking: 0.32,
      y: 12.5,
    }),
    layer({
      name: 'Hosts',
      text: s?.hosts ?? 'Amelia & Jonah',
      font: design.heading,
      size: 8.4,
      color: ink,
      lineHeight: 1.06,
      y: 23.5,
    }),
    layer({
      name: 'Occasion',
      text: s?.occasion ?? 'for a late-summer supper',
      font: design.body,
      size: 3.1,
      color: ink,
      italic: true,
      y: 36,
    }),
    layer({
      name: 'Date',
      text: s?.date ?? 'Saturday, the eleventh of September',
      font: design.body,
      size: 2.9,
      color: ink,
      uppercase: true,
      tracking: 0.14,
      y: 50,
    }),
    layer({
      name: 'Time',
      text: s?.time ?? "Seven o'clock in the evening",
      font: design.body,
      size: 2.9,
      color: ink,
      y: 56,
    }),
    layer({
      name: 'Venue',
      text: s?.venue ?? 'The Old Fig House',
      font: design.heading,
      size: 5,
      color: ink,
      y: 68,
    }),
    layer({
      name: 'Address',
      text: s?.address ?? '14 Marlow Lane · Hudson, New York',
      font: design.body,
      size: 2.4,
      color: ink,
      y: 76,
    }),
    layer({
      name: 'Note',
      text: s?.note ?? 'Dinner, drinks & dancing to follow',
      font: design.body,
      size: 2.3,
      color: ink,
      italic: true,
      y: 86,
    }),
  ];

  const layout = design.cardLayout ?? 'classic';
  const compositions: Record<Exclude<CardLayout, 'classic'>, Record<string, Partial<TextLayer>>> = {
    editorial: {
      Eyebrow: { x: 12, y: 10, width: 76, size: 2, align: 'left', tracking: 0.27 },
      Hosts: { x: 12, y: 21, width: 76, size: 8.1, align: 'left', lineHeight: 1.02 },
      Occasion: { x: 12, y: 35, width: 74, size: 3, align: 'left' },
      Date: { x: 12, y: 51, width: 70, size: 2.65, align: 'left', tracking: 0.09, uppercase: false },
      Time: { x: 12, y: 56, width: 70, size: 2.65, align: 'left' },
      Venue: { x: 12, y: 69, width: 75, size: 5.2, align: 'left' },
      Address: { x: 12, y: 77, width: 73, size: 2.25, align: 'left' },
      Note: { x: 12, y: 88, width: 76, size: 2.25, align: 'left' },
    },
    poster: {
      Eyebrow: { x: 6, y: 10, width: 88, size: 2, tracking: 0.36 },
      Hosts: { x: 6, y: 22, width: 88, size: 9.4, lineHeight: 0.96, tracking: -0.025 },
      Occasion: { x: 9, y: 41, width: 82, size: 3.4, italic: false },
      Date: { x: 10, y: 60, width: 80, size: 3, tracking: 0.16 },
      Time: { x: 12, y: 66, width: 76, size: 2.65 },
      Venue: { x: 6, y: 77, width: 88, size: 5.7, lineHeight: 1.03 },
      Address: { x: 10, y: 85, width: 80, size: 2.2, tracking: 0.03 },
      Note: { x: 9, y: 92, width: 82, size: 2.05, italic: true },
    },
    program: {
      Eyebrow: { x: 10, y: 8.5, width: 80, size: 1.9, tracking: 0.29 },
      Hosts: { x: 8, y: 18, width: 84, size: 7.1, lineHeight: 1.02 },
      Occasion: { x: 12, y: 29, width: 76, size: 2.8 },
      Date: { x: 12, y: 43, width: 76, size: 2.55, tracking: 0.1 },
      Time: { x: 12, y: 49, width: 76, size: 2.55 },
      Venue: { x: 9, y: 62, width: 82, size: 4.8 },
      Address: { x: 12, y: 69, width: 76, size: 2.2 },
      Note: { x: 12, y: 85, width: 76, size: 2.2, italic: true },
    },
    letter: {
      Eyebrow: { x: 13, y: 10, width: 74, size: 2.1, align: 'left', tracking: 0.16, uppercase: false },
      Hosts: { x: 13, y: 21, width: 74, size: 7, align: 'left', lineHeight: 1.1 },
      Occasion: { x: 13, y: 33, width: 73, size: 2.85, align: 'left' },
      Date: { x: 13, y: 57, width: 74, size: 2.6, align: 'left', tracking: 0, uppercase: false },
      Time: { x: 13, y: 63, width: 74, size: 2.6, align: 'left' },
      Venue: { x: 13, y: 74, width: 74, size: 4.7, align: 'left' },
      Address: { x: 13, y: 81, width: 74, size: 2.2, align: 'left' },
      Note: { x: 13, y: 44, width: 74, size: 2.45, align: 'left', italic: true, lineHeight: 1.45 },
    },
  };

  const positioned = layout === 'classic' ? layers
    : layers.map((item) => ({ ...item, ...compositions[layout][item.name] }));
  // The immersive cards have their own typographic arrangements within the
  // existing editable text layers.
  const bespoke: Record<string, Record<string, Partial<TextLayer>>> = {
    'imperial-vault': {
      Hosts: { x: 12, y: 24, width: 76, size: 8.8 },
      Date: { x: 12, y: 48 }, Venue: { x: 12, y: 66 }, Note: { x: 12, y: 84 },
    },
    'celestial-letter': {
      Eyebrow: { y: 12 }, Hosts: { y: 25, size: 7.5 }, Occasion: { y: 36 },
      Note: { y: 48, size: 2.6 }, Date: { y: 61 }, Time: { y: 66 }, Venue: { y: 76 }, Address: { y: 83 },
    },
    'secret-garden-bloom': {
      Eyebrow: { y: 15 }, Hosts: { x: 14, y: 27, width: 72, size: 7.8 },
      Occasion: { y: 39 }, Date: { y: 53 }, Time: { y: 59 }, Venue: { y: 70 }, Address: { y: 77 }, Note: { y: 85 },
    },
    'grand-theatre': {
      Eyebrow: { y: 10 }, Hosts: { y: 20, size: 9 }, Occasion: { y: 34 },
      Date: { y: 47, size: 3.1 }, Time: { y: 53 }, Venue: { y: 67, size: 5.4 }, Note: { y: 86 },
    },
    'crystal-chamber': {
      Eyebrow: { y: 11 }, Hosts: { y: 25, size: 9.1 }, Occasion: { y: 40 },
      Date: { y: 54 }, Time: { y: 60 }, Venue: { y: 72 }, Address: { y: 80 }, Note: { y: 89 },
    },
    'japanese-puzzle': {
      Eyebrow: { x: 16, y: 13, width: 68 }, Hosts: { x: 16, y: 25, width: 68, size: 7.1 },
      Occasion: { x: 16, y: 37, width: 68 }, Note: { x: 16, y: 48, width: 68 },
      Date: { x: 16, y: 60, width: 68 }, Time: { x: 16, y: 66, width: 68 },
      Venue: { x: 16, y: 76, width: 68 }, Address: { x: 16, y: 83, width: 68 },
    },
  };
  const overrides = bespoke[design.slug];
  return overrides ? positioned.map(item => ({ ...item, ...overrides[item.name] })) : positioned;
}

/** Recompose standard invitation copy for a newly selected design while keeping
 * the host's wording, visibility and layer IDs. Custom layers keep their layout. */
export function layersForDesign(design: Design, current: TextLayer[]): TextLayer[] {
  const composed = sampleLayers(design);
  const currentByName = new Map(current.map((item) => [item.name, item]));
  const standardNames = new Set(composed.map((item) => item.name));
  const standard = composed.map((layout) => {
    const existing = currentByName.get(layout.name);
    if (!existing) return layout;
    return {
      ...layout,
      id: existing.id,
      text: existing.text,
      visible: existing.visible,
    };
  });
  const custom = current.filter((item) => !standardNames.has(item.name));
  return [...standard, ...custom];
}

export function buildInvitation(designSlug?: string): Invitation {
  const design = getDesign(designSlug ?? 'gilded-arch');
  return {
    id: newId('inv'),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    designSlug: design.slug,
    title: design.sample?.title ?? 'Late-summer supper',
    subject: design.sample?.subject ?? "You're invited: a late-summer supper",
    card: {
      ...defaultCard(design),
      layers: sampleLayers(design),
    },
    envelope: defaultEnvelope(design),
    backdrop: defaultBackdrop(design),
    event: {
      title: design.sample?.eventTitle ?? 'A Late-Summer Supper',
      host: design.sample?.host ?? 'Amelia & Jonah',
      startsAt: design.sample?.startsAt ?? '2027-09-11T19:00',
      endsAt: design.sample?.endsAt ?? '2027-09-11T23:00',
      location: design.sample?.venue ?? 'The Old Fig House',
      address: design.sample?.address ?? '14 Marlow Lane, Hudson, NY 12534',
      description:
        design.sample?.description ??
        'A long table under the fig tree — supper, wine, and dancing until the candles burn out. Come as you are.',
      dressCode: design.sample?.dressCode ?? 'Garden formal',
    },
    settings: {
      collectRsvp: true,
      // New invitations are private until the host deliberately opens access.
      visibility: 'private',
      requireApproval: false,
      waitlistEnabled: true,
      showGuestList: true,
      allowPlusOnes: true,
      maxPlusOnes: 2,
      capacity: null,
      deadline: design.sample ? deadlineBefore(design.sample.startsAt) : '2027-09-01T23:59',
      headcount: true,
      textUpdates: true,
      questions: [
        {
          id: newId('q'),
          label: 'Anything we should know about dietary needs?',
          type: 'text',
          options: [],
          required: false,
        },
      ],
    },
    page: {
      background: design.page.background,
      text: design.page.text,
      accent: design.page.accent,
      fontBody: design.body,
      fontHeading: design.heading,
    },
    blocks: [
      {
        id: newId('block'),
        type: 'schedule',
        title: 'The evening',
        body: '7:00 — Drinks on the terrace\n8:00 — Supper is served\n10:00 — Dancing in the barn',
        url: '',
      },
      {
        id: newId('block'),
        type: 'link',
        title: 'Registry',
        body: 'Your presence is the present, but if you insist.',
        // No URL on purpose: a seeded placeholder would ship as a dead button to
        // every guest. The link field fills it in, and the button appears then.
        url: '',
      },
    ],
    guests: [],
    seating: { tables: [] },
  };
}
