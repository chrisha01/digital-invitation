'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import EnvelopeCard from '@/components/EnvelopeCard';
import InvitationCard from '@/components/InvitationCard';
import ImmersiveScene from '@/components/immersive/ImmersiveScene';
import { isImmersiveId } from '@/components/immersive/scene-types';
import { backdropStyle } from '@/lib/backdrop';
import { defaultBackdrop, defaultCard, defaultEnvelope, DESIGNS } from '@/lib/designs';
import { sampleLayers } from '@/lib/defaults';
import { envelopeAnimation, ENVELOPE_ANIMATIONS } from '@/lib/envelope-animations';
import { FONTS } from '@/lib/fonts';
import type { Backdrop, Card, DriftId, Envelope, EnvelopeForm, PortraitShape, TextLayer } from '@/lib/types';
import styles from './stationery-bridge.module.css';

type Mode = 'card' | 'envelope' | 'opening' | 'gallery';
type Asset = string | { uri: string; token?: string };
type CatalogItem = { slug: string; name?: string; category?: string; newTemplate?: boolean; card?: Partial<Card>; envelope?: Partial<Envelope>; backdrop?: Partial<Backdrop> };
type Payload = {
  mode: Mode; designSlug?: string; card?: Partial<Card>; envelope?: Partial<Envelope>;
  host?: string; recipient?: string; backdrop?: Partial<Backdrop>; photo?: Asset; portrait?: Asset;
  catalog?: CatalogItem[]; selected?: string; side?: 'card' | 'envelope'; reduced?: boolean;
};
type Message = { type: 'ready' | 'rendered' | 'select-layer' | 'select-design' | 'opening' | 'opened'; id?: string };

declare global {
  interface Window {
    gatherlyRender?: (payload: unknown) => void;
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

function post(message: Message) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function shortText(value: unknown, fallback = '', limit = 500) {
  return typeof value === 'string' ? value.slice(0, limit) : fallback;
}
function color(value: unknown, fallback: string) {
  if (typeof value !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) return fallback;
  return value.length === 4 ? '#' + [...value.slice(1)].map(part => part + part).join('') : value;
}
function number(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}
function choice<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? value as T : fallback;
}
function font(value: unknown, fallback: string) {
  return FONTS.find(item => item.stack === value || item.label === value)?.stack ?? fallback;
}
function cleanLayer(value: unknown, fallback: TextLayer, index: number): TextLayer {
  const l = record(value);
  const id = typeof l.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(l.id) ? l.id : 'layer_' + index;
  return {
    id, name: shortText(l.name, fallback.name, 80), text: shortText(l.text, fallback.text, 1200),
    font: font(l.font, fallback.font), color: color(l.color, fallback.color),
    size: number(l.size, fallback.size, .5, 30), weight: number(l.weight, fallback.weight, 100, 900),
    italic: typeof l.italic === 'boolean' ? l.italic : fallback.italic,
    uppercase: typeof l.uppercase === 'boolean' ? l.uppercase : fallback.uppercase,
    tracking: number(l.tracking, fallback.tracking, -.2, 1),
    lineHeight: number(l.lineHeight, fallback.lineHeight, .7, 3),
    align: choice(l.align, ['left', 'center', 'right'], fallback.align),
    x: number(l.x, fallback.x, -30, 100), y: number(l.y, fallback.y, -5, 99),
    width: number(l.width, fallback.width, 1, 130),
    visible: typeof l.visible === 'boolean' ? l.visible : fallback.visible,
  };
}

function makeScene(payload: Payload) {
  const design = DESIGNS.find(item => item.slug === payload.designSlug) ?? DESIGNS[0];
  const base = { ...defaultCard(design), layers: sampleLayers(design).map((layer, index) => ({
    ...layer, id: 'sample_' + index,
  })) };
  const raw = record(payload.card);
  const layers = Array.isArray(raw.layers) ? raw.layers.slice(0, 40).map((layer, index) =>
    cleanLayer(layer, base.layers[index] ?? base.layers[0], index)) : base.layers;
  const card: Card = {
    ...base, layers,
    background: color(raw.background, base.background), ink: color(raw.ink, base.ink),
    accent: color(raw.accent, base.accent), borderColor: color(raw.borderColor, base.borderColor),
    border: choice(raw.border, ['none', 'rule', 'double', 'frame'], base.border),
    motif: raw.motif === null ? null : shortText(raw.motif, base.motif ?? '', 60) || null,
    photoOpacity: number(raw.photoOpacity, base.photoOpacity, 0, 1),
    portraitShape: choice<PortraitShape>(raw.portraitShape, ['circle', 'arch', 'oval', 'soft'], base.portraitShape),
    portraitSize: number(raw.portraitSize, base.portraitSize, 5, 90),
    ...(typeof raw.portraitX === 'number' && typeof raw.portraitY === 'number'
      ? { portraitX: number(raw.portraitX, 50, 0, 100), portraitY: number(raw.portraitY, 10, 0, 100) } : {}),
    drift: raw.drift == null ? (raw.drift === null ? null : base.drift) : choice<DriftId>(raw.drift, ['leaves', 'petals', 'confetti', 'sparkle', 'motes', 'snow'], base.drift ?? 'motes'),
    photo: null, portrait: null,
  };
  const env = defaultEnvelope(design);
  const e = record(payload.envelope);
  const template = DESIGNS.map(item => item.envelope.templateId).find(id => id && id === e.templateId);
  const envelope: Envelope = {
    ...env,
    enabled: typeof e.enabled === 'boolean' ? e.enabled : env.enabled,
    ...(template ? { templateId: template } : {}),
    form: choice<EnvelopeForm>(e.form, ['classic', 'gatefold', 'belly-band', 'square', 'folio', 'slipcase', 'ribbon-wrap'], env.form ?? 'classic'),
    color: color(e.color, env.color), sealColor: color(e.sealColor, env.sealColor),
    linerColor: color(e.linerColor, env.linerColor), linerColor2: color(e.linerColor2, env.linerColor2),
    stampColor: color(e.stampColor, env.stampColor),
    flap: choice(e.flap, ['pointed', 'rounded', 'flat'], env.flap),
    texture: choice(e.texture, ['smooth', 'laid', 'grain', 'cotton', 'linen', 'hammered', 'speckled', 'vellum'], env.texture),
    seal: choice(e.seal, ['none', 'monogram', 'rosette', 'floral', 'crest', 'heart', 'star'], env.seal),
    linerPattern: choice(e.linerPattern, ['none', 'solid', 'stripe', 'dots', 'scallop', 'bloom', 'herringbone', 'gingham', 'stars', 'vine', 'waves', 'marble'], env.linerPattern),
    openAnimation: choice(e.openAnimation, ENVELOPE_ANIMATIONS.map(item => item.id), env.openAnimation),
    stamp: shortText(e.stamp, env.stamp, 40).replace(/[^a-z-]/g, ''),
    font: font(e.font, env.font), returnAddress: shortText(e.returnAddress, env.returnAddress, 200),
    showSealInitial: typeof e.showSealInitial === 'boolean' ? e.showSealInitial : env.showSealInitial,
  };
  const backdrop = defaultBackdrop(design);
  const b = record(payload.backdrop);
  const safeBackdrop: Backdrop = {
    ...backdrop, image: null, color1: color(b.color1, backdrop.color1), color2: color(b.color2, backdrop.color2),
    pattern: choice(b.pattern, ['plain', 'paper', 'linen', 'gradient', 'confetti', 'sunburst', 'botanical', 'stars', 'marble', 'gingham', 'arches', 'ribbons', 'upload'], backdrop.pattern),
  };
  return { designSlug: design.slug, card, envelope, backdrop: safeBackdrop };
}

/** Only raster data and narrowly scoped same-origin image routes are accepted. */
async function resolveAsset(asset: unknown, signal: AbortSignal): Promise<string | null> {
  const a = typeof asset === 'string' ? { uri: asset } : record(asset);
  const uri = typeof a.uri === 'string' ? a.uri : '';
  if (uri.length > 5_000_100) return null;
  if (/^data:image\/(jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(uri)) return uri;
  let url: URL;
  try { url = new URL(uri, window.location.origin); } catch { return null; }
  if (url.origin !== window.location.origin || url.username || url.password || url.search || url.hash) return null;
  const allowed = /^\/api\/mobile\/invitations\/[A-Za-z0-9_-]{1,128}\/design\/assets\/(photo|portrait|backdrop)$/.test(url.pathname)
    || /^\/api\/images\/invitations\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9-]+\.(jpg|png|webp|gif|avif)$/i.test(url.pathname);
  if (!allowed) return null;
  const token = typeof a.token === 'string' && /^[A-Za-z0-9_.-]{1,4096}$/.test(a.token) ? a.token : null;
  if (url.pathname.startsWith('/api/mobile/') && !token) return null;
  try {
    const response = await fetch(url.pathname, {
      signal, redirect: 'error', credentials: 'same-origin', cache: 'no-store',
      headers: token && url.pathname.startsWith('/api/mobile/') ? { Authorization: 'Bearer ' + token } : {},
    });
    if (!response.ok || !/^image\/(jpeg|png|webp|gif|avif)(?:;|$)/i.test(response.headers.get('content-type') ?? '')) return null;
    const blob = await response.blob();
    return blob.size <= 3_500_000 && !signal.aborted ? URL.createObjectURL(blob) : null;
  } catch { return null; }
}

function Gallery({ payload }: { payload: Payload }) {
  const items = Array.isArray(payload.catalog) ? payload.catalog.slice(0, 250) : [];
  return <div className={styles.gallery}>
    {items.map((item, index) => {
      if (!item || typeof item.slug !== 'string' || !DESIGNS.some(d => d.slug === item.slug)) return null;
      const scene = makeScene({ mode: 'gallery', designSlug: item.slug, card: item.card, envelope: item.envelope, backdrop: item.backdrop });
      const name = shortText(item.name, DESIGNS.find(d => d.slug === item.slug)?.name ?? item.slug, 80);
      return <button key={item.slug + index} type="button" className={styles.tile}
        aria-pressed={payload.selected === item.slug} onClick={() => post({ type: 'select-design', id: item.slug })}>
        <span className={styles.tileArt} style={backdropStyle(scene.backdrop)}>
          {payload.side === 'envelope'
            ? <EnvelopeCard envelope={scene.envelope} designSlug={scene.designSlug} showRecipientName={false}
                monogram={payload.host} />
            : <span className={styles.tileCard}><InvitationCard inv={scene} /></span>}
        </span>
        <span className={styles.tileName}>{name}</span>
        <span className={styles.tileMeta}>{shortText(item.category, '', 50)}{item.newTemplate ? ' · New' : ''}</span>
      </button>;
    })}
  </div>;
}

type Stage = 'closed' | 'opening' | 'peek' | 'card' | 'done';

function Scene({ payload }: { payload: Payload }) {
  const scene = useMemo(() => makeScene(payload), [payload]);
  const [assets, setAssets] = useState<{ photo: string | null; portrait: string | null; backdrop: string | null }>({ photo: null, portrait: null, backdrop: null });
  const [stage, setStage] = useState<Stage>('closed');
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const urls: string[] = [];
    const rawCard = record(payload.card);
    void Promise.all([
      resolveAsset(payload.photo ?? rawCard.photo, controller.signal),
      resolveAsset(payload.portrait ?? rawCard.portrait, controller.signal),
      resolveAsset(record(payload.backdrop).image, controller.signal),
    ]).then(([photo, portrait, backdrop]) => {
      for (const url of [photo, portrait, backdrop]) if (url?.startsWith('blob:')) urls.push(url);
      if (controller.signal.aborted) {
        urls.forEach(url => URL.revokeObjectURL(url));
        return;
      }
      setAssets({ photo, portrait, backdrop });
    });
    return () => {
      controller.abort();
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [payload]);
  useEffect(() => () => timers.current.forEach(timer => window.clearTimeout(timer)), []);
  const inv = { designSlug: scene.designSlug, card: { ...scene.card, photo: assets.photo, portrait: assets.portrait } };
  const backdrop = { ...scene.backdrop, image: assets.backdrop };
  const motion = envelopeAnimation(scene.envelope.openAnimation);
  function finish() {
    timers.current.forEach(timer => window.clearTimeout(timer));
    timers.current = [];
    setStage('done');
    post({ type: 'opened' });
  }
  function open() {
    if (stage !== 'closed') return;
    post({ type: 'opening' });
    if (payload.reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    setStage('opening');
    timers.current = [
      window.setTimeout(() => setStage('peek'), motion.peekAt),
      window.setTimeout(() => setStage('card'), motion.cardAt),
      window.setTimeout(finish, motion.doneAt),
    ];
  }
  const stageClass = styles.stage + (payload.reduced ? ' ' + styles.reduced : '');
  if (payload.mode === 'card') return <div className={stageClass} style={backdropStyle(backdrop)}>
    <div className={styles.card}>
      <InvitationCard inv={inv} editable onLayerClick={id => post({ type: 'select-layer', id })} />
    </div>
  </div>;
  if (payload.mode === 'envelope') return <div className={stageClass} style={backdropStyle(backdrop)}>
    <div className={styles.envelope}>
      <EnvelopeCard envelope={scene.envelope} designSlug={scene.designSlug}
        guestName={shortText(payload.recipient, 'Guest name', 100)} monogram={shortText(payload.host, '', 100)} />
    </div>
  </div>;
  if (isImmersiveId(scene.envelope.templateId) && stage !== 'done') {
    const kind = scene.envelope.templateId;
    const start = () => {
      if (stage !== 'closed') return;
      post({ type: 'opening' });
      setStage(payload.reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'card' : 'opening');
    };
    return <div className={stageClass} style={backdropStyle(backdrop)}>
      <div className={styles.immersive}>
        <ImmersiveScene kind={kind} envelope={scene.envelope}
          recipient={shortText(payload.recipient, 'Guest name', 100)} monogram={payload.host}
          card={<InvitationCard inv={inv} />}
          phase={stage === 'closed' ? 'idle' : stage === 'opening' ? 'opening' : 'opened'}
          onSettled={() => setStage('card')} />
        {stage === 'closed' ? <button type="button" className={styles.skip} onClick={start}>Open invitation</button>
          : stage === 'opening' ? <button type="button" className={styles.skip} onClick={() => setStage('card')}>Skip motion</button>
          : <div className={styles.immersiveActions}>
            <button type="button" className={styles.skip} onClick={() => setStage('closed')}>Replay</button>
            <button type="button" className={styles.skip} onClick={finish}>View card</button>
          </div>}
      </div>
    </div>;
  }
  const showEnvelope = stage !== 'done';
  return <div className={stageClass} style={backdropStyle(backdrop)}>
    {showEnvelope ? <div className={styles.envelope + ' ' + (stage === 'card' ? styles.leaving : '')}>
      <button type="button" className={styles.openButton} onClick={open} disabled={stage !== 'closed'}
        aria-label="Open invitation">
        <EnvelopeCard envelope={scene.envelope} designSlug={scene.designSlug}
          guestName={shortText(payload.recipient, 'Guest name', 100)} monogram={shortText(payload.host, '', 100)}
          open={stage !== 'closed'} peeking={stage === 'peek' || stage === 'card'}
          peek={stage === 'closed' ? undefined : <InvitationCard inv={inv} />}
          className={stage === 'closed' ? 'is-clickable' : stage === 'peek' ? 'is-peek' : 'is-opening'} />
      </button>
      <p className={styles.hint}>{stage === 'closed' ? 'Tap the envelope' : stage === 'opening' ? 'Opening…' : ''}</p>
      {stage !== 'closed' ? <button type="button" className={styles.skip} onClick={finish}>Skip animation</button> : null}
    </div> : null}
    {stage === 'card' || stage === 'done' ? <div className={stage === 'card' ? styles.openingCard : styles.card}><InvitationCard inv={inv} /></div> : null}
  </div>;
}

export default function StationeryBridge({ sample }: { sample?: string }) {
  const [input, setInput] = useState<{ payload: Payload; revision: number } | null>(() =>
    sample ? { payload: { mode: 'opening', designSlug: sample }, revision: 0 } : null);
  useEffect(() => {
    if (!input) return;
    const frame = window.requestAnimationFrame(() => post({ type: 'rendered' }));
    return () => window.cancelAnimationFrame(frame);
  }, [input]);
  useEffect(() => {
    function render(value: unknown) {
      let parsed: unknown = value;
      if (typeof value === 'string') {
        if (value.length > 12_000_000) return;
        try { parsed = JSON.parse(value); } catch { return; }
      }
      const obj = record(parsed);
      if (!['card', 'envelope', 'opening', 'gallery'].includes(String(obj.mode))) return;
      setInput(previous => ({ payload: obj as Payload, revision: (previous?.revision ?? 0) + 1 }));
    }
    function receive(event: MessageEvent) {
      if (event.origin && event.origin !== 'null' && event.origin !== window.location.origin) return;
      render(event.data);
    }
    window.gatherlyRender = render;
    window.addEventListener('message', receive);
    document.addEventListener('message', receive as EventListener);
    post({ type: 'ready' });
    return () => {
      delete window.gatherlyRender;
      window.removeEventListener('message', receive);
      document.removeEventListener('message', receive as EventListener);
    };
  }, []);
  if (!input) return <div className={styles.stage} />;
  return input.payload.mode === 'gallery'
    ? <Gallery payload={input.payload} />
    : <Scene key={input.revision} payload={input.payload} />;
}
