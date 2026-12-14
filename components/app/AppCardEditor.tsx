'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import EditorSaveFeedback from '@/components/EditorSaveFeedback';
import InvitationCard from '@/components/InvitationCard';
import { useInvitationEditor } from '@/components/useInvitationEditor';
import { FONTS } from '@/lib/fonts';
import { uploadImage } from '@/lib/upload-image';
import GuestDetailsFields from './GuestDetailsFields';
import { layersForDesign } from '@/lib/defaults';
import {
  DESIGNS,
  defaultBackdrop,
  defaultCard,
  defaultEnvelope,
  getDesign,
} from '@/lib/designs';
import type { PlanKey } from '@/lib/plan-caps';
import type { Invitation, PortraitShape } from '@/lib/types';
import ClaimDraftAction from './ClaimDraftAction';
import EventVisibilityToggle from './EventVisibilityToggle';
import styles from './AppCardEditor.module.css';

const pad = (n: number) => String(n).padStart(2, '0');

/** The nearest ancestor that actually scrolls this element. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}

/** ISO date → the value a datetime-local input expects. */
function toLocalInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

const sections = [
  ['titles', 'Names'],
  ['words', 'Card text'],
  ['design', 'Design'],
  ['ink', 'Colours'],
  ['event', 'Event details'],
  ['advanced', 'Advanced options'],
] as const;
type Section = (typeof sections)[number][0];

/** Quick edits for the card and event; the full editor handles artwork and RSVP. */
export default function AppCardEditor({
  initial,
  plan,
}: {
  initial: Invitation;
  plan: PlanKey;
}) {
  const { inv, update: saveUpdate, status, retry, leaving, afterSave } = useInvitationEditor(initial, 700);
  const [zoom, setZoom] = useState(false);
  const [canvasTool, setCanvasTool] = useState<'select' | 'pan' | 'text' | 'look' | 'details' | 'more'>('select');
  const [canvasZoom, setCanvasZoom] = useState(1);
  const [canvasPan, setCanvasPan] = useState({ x: 0, y: 0 });
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  const [uploading, setUploading] = useState<'photo' | 'portrait' | 'registry' | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [registryImageError, setRegistryImageError] = useState('');
  const [locationNotice, setLocationNotice] = useState('');
  const [section, setSection] = useState<Section | ''>('');
  const [adjustingLayerId, setAdjustingLayerId] = useState<string | null>(null);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [designFilter, setDesignFilter] = useState('');
  const current = useRef(initial);
  const history = useRef<{ past: Invitation[]; future: Invitation[] }>({ past: [], future: [] });
  const [, setHistoryRevision] = useState(0);
  const invitationHref = inv.ownerId ? `/app/i/${inv.id}` : `/i/${inv.id}`;
  const done = () => void afterSave(`${invitationHref}?guide=after-edit`);
  const fullEditorHref = `/create?id=${encodeURIComponent(inv.id)}`;
  const fieldId = useId();
  const headings = useRef<Partial<Record<Section, HTMLHeadingElement | null>>>({});
  const railRef = useRef<HTMLElement>(null);
  const layerInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const focusBack = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const panStart = useRef<{ x: number; y: number; originX: number; originY: number } | null>(null);
  const portraitInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  function useVenueLocation() {
    setLocationNotice('');
    if (!navigator.geolocation) {
      setLocationNotice('Location is not available in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        update((draft) => {
          draft.discoverability = {
            ...draft.discoverability,
            area: draft.discoverability?.area ?? '',
            latitude: Math.round(coords.latitude * 100) / 100,
            longitude: Math.round(coords.longitude * 100) / 100,
          };
        });
        setLocationNotice('Approximate venue location saved.');
      },
      () => setLocationNotice('Could not get your location. Allow access or try again at the venue.'),
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 12_000 },
    );
  }

  function applySnapshot(snapshot: Invitation) {
    const next = structuredClone(snapshot);
    current.current = next;
    saveUpdate((draft) => Object.assign(draft, next));
  }

  function update(mutate: (draft: Invitation) => void) {
    const before = current.current;
    const next = structuredClone(before);
    mutate(next);
    if (JSON.stringify(next) === JSON.stringify(before)) return;
    history.current.past.push(before);
    if (history.current.past.length > 50) history.current.past.shift();
    history.current.future = [];
    setHistoryRevision((revision) => revision + 1);
    applySnapshot(next);
  }

  function undo() {
    const previous = history.current.past.pop();
    if (!previous) return;
    history.current.future.unshift(current.current);
    applySnapshot(previous);
    setHistoryRevision((revision) => revision + 1);
  }

  function redo() {
    const next = history.current.future.shift();
    if (!next) return;
    history.current.past.push(current.current);
    applySnapshot(next);
    setHistoryRevision((revision) => revision + 1);
  }

  async function pickImage(file: File | null, slot: 'photo' | 'portrait') {
    if (!file) return;
    if (file.size > 3_500_000) {
      setUploadError('Choose an image under 3.5 MB.');
      return;
    }
    setUploadError('');
    setUploading(slot);
    try {
      const url = await uploadImage(file);
      update((draft) => {
        if (slot === 'photo') draft.card.photo = url;
        else {
          draft.card.portrait = url;
          if (typeof draft.card.portraitX !== 'number') seatPortrait(draft);
        }
      });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'That image could not be uploaded.');
    } finally {
      setUploading(null);
    }
  }

  async function pickRegistryImage(file: File | null) {
    if (!file) return;
    setRegistryImageError('');
    if (!file.type.startsWith('image/')) {
      setRegistryImageError('Choose an image file.');
      return;
    }
    if (file.size > 3_500_000) {
      setRegistryImageError('Please choose an image under 3.5 MB.');
      return;
    }
    setUploading('registry');
    try {
      const url = await uploadImage(file);
      update((draft) => { draft.event.guestInfo = { ...draft.event.guestInfo, registryImage: url }; });
    } catch (error) {
      setRegistryImageError(error instanceof Error ? error.message : 'That image could not be uploaded.');
    } finally {
      setUploading(null);
    }
  }

  function seatPortrait(draft: Invitation) {
    const size = draft.card.portraitSize ?? 16;
    const shape = draft.card.portraitShape ?? 'circle';
    const aspect = shape === 'arch' ? 1.16 : shape === 'oval' ? 4 / 3 : 1;
    const height = (size * aspect) / 1.4;
    const topLine = draft.card.layers.filter((layer) => layer.visible).reduce<number | null>(
      (min, layer) => min === null || layer.y < min ? layer.y : min,
      null,
    ) ?? 14;
    const hosts = draft.card.layers.find((layer) => layer.name === 'Hosts' && layer.visible);
    draft.card.portraitX = hosts ? Math.round((hosts.x + hosts.width / 2) * 10) / 10 : 50;
    draft.card.portraitY = Math.round(Math.max(topLine - 1 - height / 2, height / 2 + 0.5) * 10) / 10;
  }

  function changeZoom(delta: number) {
    setCanvasZoom((value) => Math.max(1, Math.min(2.4, Math.round((value + delta) * 10) / 10)));
    if (canvasZoom + delta <= 1) setCanvasPan({ x: 0, y: 0 });
  }

  function handleStagePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (canvasTool !== 'pan' || (event.target as HTMLElement).closest('button')) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    panStart.current = { x: event.clientX, y: event.clientY, originX: canvasPan.x, originY: canvasPan.y };
  }

  function handleStagePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = panStart.current;
    if (start) setCanvasPan({ x: start.originX + event.clientX - start.x, y: start.originY + event.clientY - start.y });
  }

  function handleStagePointerUp() { panStart.current = null; }

  function jumpTo(section: Section) {
    const heading = headings.current[section];
    const panel = heading?.parentElement;
    if (!heading || !panel) return;
    heading.focus({ preventScroll: true });
    const scroller = scrollParent(panel);
    if (!scroller) {
      panel.scrollIntoView({ block: 'start' });
      return;
    }
    // In the single column, leave room for the sticky toolbar, even if Retry
    // or larger text makes it taller. Beside the form it does not overlap.
    const rail = railRef.current;
    const stacked = rail && getComputedStyle(rail).top === '0px';
    const offset = (stacked ? rail.offsetHeight : 0) + 12;
    const top = panel.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTo({ top: scroller.scrollTop + top - offset });
  }

  // Tapping a line in the enlarged preview puts the cursor in that line's field.
  // Focus after the smooth scroll so the browser and the scroll agree on where
  // to land (and the keyboard opening doesn't cancel the scroll).
  function jumpToLayer(layerId: string) {
    const input = layerInputs.current[layerId];
    setActiveLayerId(layerId);
    setAdjustingLayerId(layerId);
    setZoom(false);
    if (!input) return;
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      input.focus({ preventScroll: true });
      input.select();
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 320);
  }
  function updateLayer(layerId: string, patch: Partial<Invitation['card']['layers'][number]>) {
    update((draft) => {
      const target = draft.card.layers.find((row) => row.id === layerId);
      if (target) Object.assign(target, patch);
    });
  }
  // The enlarged preview is a modal: Escape closes it, focus starts on Close,
  // Tab stays inside, and the Preview button gets focus back on the way out.
  useEffect(() => {
    if (!zoom) return;
    focusBack.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setZoom(false);
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      // preventScroll: the preview button is sticky, but focusing it without this
      // snaps the editor back to the top of the page.
      focusBack.current?.focus?.({ preventScroll: true });
    };
  }, [zoom]);

  useEffect(() => {
    const onHistoryKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onHistoryKey);
    return () => window.removeEventListener('keydown', onHistoryKey);
  });

  function applyDesign(slug: string) {
    update((draft) => {
      const design = getDesign(slug);
      const thin = new Set(['Hosts', 'Venue']);
      draft.designSlug = design.slug;
      const portrait = draft.card.portrait ?? null;
      const portraitX = draft.card.portraitX;
      const portraitY = draft.card.portraitY;
      draft.card = {
        ...defaultCard(design),
        portrait,
        portraitX,
        portraitY,
        layers: layersForDesign(design, draft.card.layers).map((layer) => ({
          ...layer,
          color: design.card.ink,
          font: thin.has(layer.name) ? design.heading : design.body,
        })),
      };
      draft.envelope = {
        ...defaultEnvelope(design),
        enabled: draft.envelope.enabled,
        returnAddress: draft.envelope.returnAddress,
      };
      draft.backdrop = defaultBackdrop(design);
      draft.page = {
        background: design.page.background,
        text: design.page.text,
        accent: design.page.accent,
        fontBody: design.body,
        fontHeading: design.heading,
      };
    });
  }

  function setInk(color: string) {
    update((draft) => {
      draft.card.ink = color;
      draft.card.layers.forEach((layer) => {
        layer.color = color;
      });
      draft.page.text = color;
    });
  }

  const canvasTools = (
    <nav className={styles.canvasTools} aria-label="Card editing tools">
      {(['select', 'pan', 'text', 'look', 'details', 'more'] as const).map((tool) => (
        <button key={tool} type="button" className={canvasTool === tool ? styles.toolActive : ''} aria-pressed={canvasTool === tool} onClick={() => { setCanvasTool(tool); if (tool === 'details' || tool === 'look') setDrawerExpanded(true); }}>
          <span aria-hidden="true">{tool === 'select' ? '↖' : tool === 'pan' ? '✋' : tool === 'text' ? 'T' : tool === 'look' ? '◐' : tool === 'details' ? '◷' : '•••'}</span>
          {tool === 'select' ? 'Select' : tool === 'pan' ? 'Pan' : tool === 'text' ? 'Text' : tool === 'look' ? 'Style' : tool === 'details' ? 'Details' : 'More'}
        </button>
      ))}
    </nav>
  );

  const canvasContext = (
    <section className={`${styles.contextPanel} ${drawerExpanded ? styles.drawerExpanded : ''}`} aria-label={`${canvasTool} controls`}>
      <div className={styles.drawerHandle}><span aria-hidden="true" /><button type="button" aria-expanded={drawerExpanded} onClick={() => setDrawerExpanded((value) => !value)}>{drawerExpanded ? 'Collapse tools' : 'Expand tools'}</button></div>
      {canvasTool === 'text' ? (() => {
        const layer = inv.card.layers.find((row) => row.id === activeLayerId);
        if (!layer) return <p>Tap a line on the card to select and edit it.</p>;
        return <>
          <div className={styles.panelTitle}><strong>{layer.name}</strong><button type="button" onClick={() => updateLayer(layer.id, { visible: !layer.visible })}>{layer.visible ? 'Hide' : 'Show'}</button></div>
          <input className="input" aria-label={`Edit ${layer.name}`} value={layer.text} onChange={(e) => updateLayer(layer.id, { text: e.target.value })} />
          <label className={styles.canvasField}>Font <select className="input" value={layer.font} onChange={(e) => updateLayer(layer.id, { font: e.target.value })}>{FONTS.map((font) => <option key={font.stack} value={font.stack}>{font.label}</option>)}</select></label>
          <label className={styles.canvasRange}>Size <input type="range" min={1.5} max={14} step={0.1} value={layer.size} onChange={(e) => updateLayer(layer.id, { size: Number(e.target.value) })} /></label>
          <div className={styles.textStyleRow}><label className={styles.inkPicker}>Color <input type="color" value={layer.color} onChange={(e) => updateLayer(layer.id, { color: e.target.value })} /></label><button type="button" aria-pressed={layer.italic} onClick={() => updateLayer(layer.id, { italic: !layer.italic })}>Italic</button><button type="button" aria-pressed={layer.weight >= 600} onClick={() => updateLayer(layer.id, { weight: layer.weight >= 600 ? 400 : 700 })}>Bold</button><button type="button" aria-pressed={layer.uppercase} onClick={() => updateLayer(layer.id, { uppercase: !layer.uppercase })}>Aa</button></div>
          <div className={styles.panelActions}>
            {([-1, 1] as const).flatMap((dy) => [-1, 1].map((dx) => <button key={`${dx}-${dy}`} type="button" aria-label={`Move ${layer.name} ${dy < 0 ? 'up' : 'down'} ${dx < 0 ? 'left' : 'right'}`} onClick={() => updateLayer(layer.id, { x: Math.max(0, Math.min(100, layer.x + dx)), y: Math.max(0, Math.min(100, layer.y + dy)) })}>{dy < 0 ? '↑' : '↓'}{dx < 0 ? '←' : '→'}</button>))}
            {(['left', 'center', 'right'] as const).map((align) => <button key={align} type="button" aria-pressed={layer.align === align} onClick={() => updateLayer(layer.id, { align })}>{align === 'center' ? 'Centre' : align}</button>)}
          </div>
        </>;
      })() : canvasTool === 'look' ? <>
        <div className={styles.panelTitle}><strong>Design & colour</strong></div>
        <div className={styles.designChips} aria-label="Choose a design">
          {DESIGNS.map((design) => {
            return <button key={design.slug} type="button" aria-pressed={inv.designSlug === design.slug} className={inv.designSlug === design.slug ? styles.designChipActive : ''} onClick={() => applyDesign(design.slug)}>{design.name}</button>;
          })}
        </div>
        <div className={styles.textStyleRow}><label className={styles.inkPicker}>Paper <input aria-label="Card paper color" type="color" value={inv.card.background} onChange={(e) => update((draft) => { draft.card.background = e.target.value; })} /></label><label className={styles.inkPicker}>Ink <input aria-label="Card ink color" type="color" value={inv.card.ink} onChange={(e) => setInk(e.target.value)} /></label><label className={styles.inkPicker}>Accent <input aria-label="Card accent color" type="color" value={inv.card.accent} onChange={(e) => update((draft) => { draft.card.accent = e.target.value; draft.card.borderColor = e.target.value; })} /></label></div>
        <div className={styles.artworkBlock}><strong>Portrait</strong><input ref={portraitInput} className={styles.hiddenUpload} type="file" accept="image/*" disabled={uploading !== null} onChange={(e) => { void pickImage(e.target.files?.[0] ?? null, 'portrait'); e.target.value = ''; }} /><div className={styles.panelActions}><button type="button" disabled={uploading !== null} onClick={() => portraitInput.current?.click()}>{uploading === 'portrait' ? 'Uploading…' : inv.card.portrait ? 'Replace' : 'Add portrait'}</button>{inv.card.portrait ? <button type="button" onClick={() => update((draft) => { draft.card.portrait = null; draft.card.portraitX = undefined; draft.card.portraitY = undefined; })}>Remove</button> : null}{typeof inv.card.portraitX === 'number' ? <button type="button" onClick={() => update((draft) => { draft.card.portraitX = undefined; draft.card.portraitY = undefined; })}>Reset position</button> : null}</div><div className={styles.textStyleRow}><label className={styles.canvasField}>Frame <select className="input" value={inv.card.portraitShape ?? 'circle'} onChange={(e) => update((draft) => { draft.card.portraitShape = e.target.value as PortraitShape; if (typeof draft.card.portraitX !== 'number') seatPortrait(draft); })}><option value="circle">Circle</option><option value="arch">Arch</option><option value="oval">Oval</option><option value="soft">Soft square</option></select></label><label className={styles.canvasRange}>Size <input type="range" min={8} max={46} step={1} value={inv.card.portraitSize ?? 16} onChange={(e) => update((draft) => { draft.card.portraitSize = Number(e.target.value); if (typeof draft.card.portraitX !== 'number') seatPortrait(draft); })} /></label></div></div>
        <div className={styles.artworkBlock}><strong>Card photo</strong><input ref={photoInput} className={styles.hiddenUpload} type="file" accept="image/*" disabled={uploading !== null} onChange={(e) => { void pickImage(e.target.files?.[0] ?? null, 'photo'); e.target.value = ''; }} /><div className={styles.panelActions}><button type="button" disabled={uploading !== null} onClick={() => photoInput.current?.click()}>{uploading === 'photo' ? 'Uploading…' : inv.card.photo ? 'Replace photo' : 'Add photo'}</button>{inv.card.photo ? <button type="button" onClick={() => update((draft) => { draft.card.photo = null; })}>Remove</button> : null}</div>{inv.card.photo ? <label className={styles.canvasRange}>Opacity <input type="range" min={0.05} max={1} step={0.05} value={inv.card.photoOpacity} onChange={(e) => update((draft) => { draft.card.photoOpacity = Number(e.target.value); })} /></label> : null}</div>
        {uploadError ? <p className={styles.uploadError} role="alert">{uploadError}</p> : null}
      </> : canvasTool === 'details' ? <>
        <label className={styles.canvasField}>Invitation name<input className="input" value={inv.title} onChange={(e) => update((draft) => { draft.title = e.target.value; })} /></label>
        <label className={styles.canvasField}>Event title<input className="input" value={inv.event.title} onChange={(e) => update((draft) => { draft.event.title = e.target.value; })} /></label>
        <label className={styles.canvasField}>Hosts<input className="input" value={inv.event.host} onChange={(e) => update((draft) => { draft.event.host = e.target.value; })} /></label>
        <label className={styles.canvasField}>Starts<input className="input" type="datetime-local" value={toLocalInput(inv.event.startsAt)} onChange={(e) => update((draft) => { const date = new Date(e.target.value); if (!Number.isNaN(date.getTime())) draft.event.startsAt = date.toISOString(); })} /></label>
        <label className={styles.canvasField}>Venue<input className="input" value={inv.event.location} onChange={(e) => update((draft) => { draft.event.location = e.target.value; })} /></label>
        <label className={styles.canvasField}>Address<input className="input" value={inv.event.address} onChange={(e) => update((draft) => { draft.event.address = e.target.value; })} /></label>
        <label className={styles.canvasField}>Description<textarea className="input" rows={2} value={inv.event.description} onChange={(e) => update((draft) => { draft.event.description = e.target.value; })} /></label>
        <GuestDetailsFields
          dressCode={inv.event.dressCode}
          guestInfo={inv.event.guestInfo}
          publicEvent={inv.settings.visibility === 'public'}
          onDressCodeChange={(value) => update((draft) => { draft.event.dressCode = value; })}
          onChange={(guestInfo) => update((draft) => { draft.event.guestInfo = guestInfo; })}
          onImagePick={(file) => void pickRegistryImage(file)}
          imageUploading={uploading === 'registry'}
          imageError={registryImageError}
        />
      </> : canvasTool === 'more' ? <>
        <strong>More editing tools</strong><p>Access the full controls for portraits, artwork, envelopes, and RSVP settings.</p>
        <Link className="btn btn-ghost" href={fullEditorHref} onNavigate={(event) => { event.preventDefault(); void afterSave(fullEditorHref); }}>Open full editor</Link>
      </> : canvasTool === 'pan' ? <p>Drag to move the canvas. Use the zoom buttons or reset to fit the card.</p> : <p>Tap a line to select it. Drag to move it, or choose Text, Style, or Details below.</p>}
    </section>
  );

  const canvasStage = (
    <div
      ref={stageRef}
      className={`${styles.canvasStage} ${canvasTool === 'pan' ? styles.panMode : ''}`}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
    >
      <div className={styles.canvasCardViewport} style={{ transform: `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom})` }}>
        <InvitationCard
          inv={inv}
          editable={canvasTool !== 'pan'}
          selectedLayerId={activeLayerId}
          guides
          onSelectLayer={(id) => { setActiveLayerId(id); setCanvasTool('text'); }}
          onLayerClick={(id) => { setActiveLayerId(id); setCanvasTool('text'); }}
          onLayerChange={updateLayer}
          onPortraitMove={(x, y) => update((draft) => { draft.card.portraitX = x; draft.card.portraitY = y; })}
          onPortraitClick={() => { if (canvasTool !== 'pan') setCanvasTool('look'); }}
          onPhotoClick={() => { if (canvasTool !== 'pan') setCanvasTool('look'); }}
          onCardClick={() => { if (canvasTool !== 'pan') setCanvasTool('look'); }}
        />
      </div>
      <div className={styles.canvasHud}>
        <div className={styles.hudGroup} aria-label="History">
          <button type="button" aria-label="Undo" title="Undo" disabled={!history.current.past.length} onClick={undo}>↶</button>
          <button type="button" aria-label="Redo" title="Redo" disabled={!history.current.future.length} onClick={redo}>↷</button>
        </div>
        <div className={styles.hudGroup} aria-label="Zoom">
          <button type="button" aria-label="Zoom out" title="Zoom out" disabled={canvasZoom <= 1} onClick={() => changeZoom(-0.2)}>−</button>
          <span>{Math.round(canvasZoom * 100)}%</span>
          <button type="button" aria-label="Zoom in" title="Zoom in" disabled={canvasZoom >= 2.4} onClick={() => changeZoom(0.2)}>+</button>
          <button type="button" aria-label="Reset zoom and position" title="Fit card" onClick={() => { setCanvasZoom(1); setCanvasPan({ x: 0, y: 0 }); }}>Fit</button>
        </div>
      </div>
    </div>
  );

  return (
    <main className={`m-page m-page-editor ${styles.page}`}>
      <section className={`${styles.mobileCanvasWorkspace} m-mobile-canvas`} aria-label="Card canvas workspace">
        <header className={styles.mobileCanvasHeader}>
          <Link href={invitationHref} prefetch={false} onNavigate={(event) => { event.preventDefault(); void afterSave(invitationHref); }}>‹ Back</Link>
          <h1>Edit card</h1>
          <div className={styles.mobileCanvasActions}>
            <EditorSaveFeedback status={status} retry={retry} className="m-edit-live" />
            <button type="button" className="btn btn-primary" onClick={done} disabled={leaving}>Done</button>
          </div>
        </header>
        {canvasStage}
        {canvasTools}
        {canvasContext}
      </section>
      <Link
        href={invitationHref}
        prefetch={false}
        className="m-back"
        onNavigate={(event) => { event.preventDefault(); void afterSave(invitationHref); }}
      >
        ‹ Invitation
      </Link>

      <header className="m-head">
        <p className="m-eyebrow">Card editor</p>
        <h1 className="m-title">Edit the card</h1>
        <p className={`m-sub ${styles.desktopSub}`}>Replace the sample words and event details before sharing. Changes save as you type.</p>
        <p className={`m-sub ${styles.mobileSub}`}>Changes save as you type. Preview the card any time.</p>
        {!inv.ownerId ? (
          <p className="m-draft-claim-note">This draft stays linked to this browser for up to a year. <ClaimDraftAction invitationId={inv.id} className="claim-draft-inline" /> to keep it in your account.</p>
        ) : null}
      </header>

      <div className={styles.workspace}>
        <aside className={styles.rail} ref={railRef} aria-label="Editor tools">
          <div className={styles.actions}>
            <div className={styles.save}>
              <EditorSaveFeedback status={status} retry={retry} className="m-edit-live" />
            </div>
            <button
              type="button"
              className={styles.miniPreview}
              aria-label="Preview card"
              aria-haspopup="dialog"
              onClick={() => setZoom(true)}
            >
              <InvitationCard inv={inv} />
              Preview
            </button>
            <button
              type="button"
              className={`btn btn-ghost ${styles.desktopPreview}`}
              aria-haspopup="dialog"
              onClick={() => setZoom(true)}
            >
              Preview
            </button>
            <button type="button" className="btn btn-primary" onClick={done} disabled={leaving}>
              Done
            </button>
          </div>
          <form
            className={styles.toolbar}
            onSubmit={(event) => {
              event.preventDefault();
              if (section) jumpTo(section);
            }}
          >
            <select
              className={styles.jump}
              aria-label="Jump to editor section"
              value={section}
              onChange={(event) => {
                setSection(sections.find(([key]) => key === event.target.value)?.[0] ?? '');
              }}
            >
              <option value="" disabled>Jump to section…</option>
              {sections.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
            <button type="submit" className="btn btn-ghost" aria-label="Go to editor section" disabled={!section}>
              Go
            </button>
          </form>
          <select
            className={`${styles.jump} ${styles.mobileJump}`}
            aria-label="Jump to editor section"
            value={section}
            onChange={(event) => {
              const next = sections.find(([key]) => key === event.target.value)?.[0] ?? '';
              setSection(next);
              if (next) jumpTo(next);
            }}
          >
            <option value="" disabled>Jump to a section…</option>
            {sections.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <div className={styles.preview}>
            <h2>Live card preview</h2>
            <InvitationCard inv={inv} />
          </div>
        </aside>

        <div className={styles.fields}>
          <section className="m-panel">
            <h2 tabIndex={-1} ref={(node) => { headings.current.titles = node; }}>Names</h2>
            <label className="field">
              <span className="field-label">Invitation name</span>
              <input
                className="input"
                value={inv.title}
                aria-describedby={`${fieldId}-workspace`}
                onChange={(e) =>
                  update((draft) => {
                    draft.title = e.target.value;
                  })
                }
              />
            </label>
            <p id={`${fieldId}-workspace`} className={styles.fieldHelp}>Use this name to find the invitation in your workspace.</p>
            <label className="field">
              <span className="field-label">Event title</span>
              <input
                className="input"
                value={inv.event.title}
                aria-describedby={`${fieldId}-event`}
                onChange={(e) =>
                  update((draft) => {
                    draft.event.title = e.target.value;
                  })
                }
              />
            </label>
            <p id={`${fieldId}-event`} className={styles.fieldHelp}>Guests see this title on the event page where they RSVP.</p>
          </section>

          <section className="m-panel">
            <h2 tabIndex={-1} ref={(node) => { headings.current.words = node; }}>The words</h2>
            <p className={styles.mobileHelper}>Edit a line here or tap it in the preview.</p>
            <p className={styles.desktopHelper}>These lines appear on the card itself. Changing the names above doesn’t change them.</p>
            {inv.card.layers.map((layer) => (
              <div className={`m-layer-edit ${styles.layerEdit} ${activeLayerId === layer.id ? styles.activeLayer : ''}`} key={layer.id}>
                <div className={styles.layerTitle}>
                  <label className="m-layer-name" htmlFor={`${fieldId}-${layer.id}`}>{layer.name}</label>
                  <button
                    type="button"
                    className={styles.adjustButton}
                    aria-expanded={adjustingLayerId === layer.id}
                    aria-controls={`${fieldId}-${layer.id}-tools`}
                    onClick={() => {
                      setActiveLayerId(layer.id);
                      setAdjustingLayerId((current) => current === layer.id ? null : layer.id);
                    }}
                  >
                    {adjustingLayerId === layer.id ? 'Done' : 'Adjust'}
                  </button>
                </div>
                <input
                  className="input"
                  id={`${fieldId}-${layer.id}`}
                  ref={(el) => {
                    layerInputs.current[layer.id] = el;
                  }}
                  value={layer.text}
                  onFocus={() => setActiveLayerId(layer.id)}
                  onChange={(e) =>
                    update((draft) => {
                      const target = draft.card.layers.find((row) => row.id === layer.id);
                      if (target) target.text = e.target.value;
                    })
                  }
                />
                <div id={`${fieldId}-${layer.id}-tools`} className={`m-layer-tools ${styles.layerTools} ${adjustingLayerId === layer.id ? styles.layerToolsOpen : ''}`}>
                  <label className="m-inline-range">
                    <span>Size</span>
                    <input
                      type="range"
                      aria-label={`${layer.name} size`}
                      min={1.5}
                      max={14}
                      step={0.1}
                      value={layer.size}
                      onChange={(e) =>
                        update((draft) => {
                          const target = draft.card.layers.find((row) => row.id === layer.id);
                          if (target) target.size = Number(e.target.value);
                        })
                      }
                    />
                  </label>
                  <div className="seg">
                    {(['left', 'center', 'right'] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        className={layer.align === align ? 'is-on' : ''}
                        aria-label={`${layer.name}: ${align === 'center' ? 'Centre' : align === 'left' ? 'Left' : 'Right'}`}
                        aria-pressed={layer.align === align}
                        onClick={() =>
                          update((draft) => {
                            const target = draft.card.layers.find((row) => row.id === layer.id);
                            if (target) target.align = align;
                          })
                        }
                      >
                        {align === 'left' ? 'Left' : align === 'center' ? 'Centre' : 'Right'}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                    onClick={() =>
                      update((draft) => {
                        const target = draft.card.layers.find((row) => row.id === layer.id);
                        if (target) target.visible = !target.visible;
                      })
                    }
                  >
                    {layer.visible ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
            ))}
          </section>

          <section className="m-panel">
            <h2 tabIndex={-1} ref={(node) => { headings.current.design = node; }}>Design</h2>
            <p>
              {plan === 'note'
                ? 'All invitation designs are available on every plan.'
                : 'Restyle the card. Your words and event details are kept.'}
            </p>
            <label className={styles.designSearch}>
              <span>Find a design</span>
              <input
                className="input"
                type="search"
                value={designFilter}
                onChange={(event) => setDesignFilter(event.target.value)}
                placeholder="Search designs"
              />
            </label>
            <div className="design-grid">
              {DESIGNS.map((design) => {
                if (designFilter.trim() && !design.name.toLowerCase().includes(designFilter.trim().toLowerCase())) return null;
                return (
                  <button
                    key={design.slug}
                    type="button"
                    className={`design-chip ${inv.designSlug === design.slug ? 'is-active' : ''}`}
                    onClick={() => applyDesign(design.slug)}
                    aria-pressed={inv.designSlug === design.slug}
                    title={design.blurb}
                  >
                    <span
                      className="design-swatch"
                      style={{
                        background: design.card.background,
                        color: design.card.ink,
                        borderColor: design.card.accent,
                      }}
                    >
                      Aa
                    </span>
                    <span className="design-name">{design.name}</span>
                  </button>
                );
              })}
            </div>
            {designFilter && !DESIGNS.some((design) => design.name.toLowerCase().includes(designFilter.trim().toLowerCase())) ? (
              <p className={styles.noDesigns}>No designs match “{designFilter}”.</p>
            ) : null}
          </section>

          <section className="m-panel">
            <h2 tabIndex={-1} ref={(node) => { headings.current.ink = node; }}>Colours</h2>
            <div className="m-colour-row">
              <label className="m-colour">
                <span>Paper</span>
                <input
                  type="color"
                  value={inv.card.background}
                  onChange={(e) =>
                    update((draft) => {
                      draft.card.background = e.target.value;
                    })
                  }
                />
              </label>
              <label className="m-colour">
                <span>Text</span>
                <input type="color" value={inv.card.ink} onChange={(e) => setInk(e.target.value)} />
              </label>
              <label className="m-colour">
                <span>Accent</span>
                <input
                  type="color"
                  value={inv.card.accent}
                  onChange={(e) =>
                    update((draft) => {
                      draft.card.accent = e.target.value;
                      draft.card.borderColor = e.target.value;
                    })
                  }
                />
              </label>
            </div>
          </section>

          <section className="m-panel">
            <h2 tabIndex={-1} ref={(node) => { headings.current.event = node; }}>The event</h2>
            <label className="field">
              <span className="field-label">Hosts</span>
              <input
                className="input"
                value={inv.event.host}
                onChange={(e) =>
                  update((draft) => {
                    draft.event.host = e.target.value;
                  })
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Starts</span>
              <input
                className="input"
                type="datetime-local"
                value={toLocalInput(inv.event.startsAt)}
                onChange={(e) =>
                  update((draft) => {
                    const date = new Date(e.target.value);
                    if (!Number.isNaN(date.getTime())) draft.event.startsAt = date.toISOString();
                  })
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Venue</span>
              <input
                className="input"
                value={inv.event.location}
                onChange={(e) =>
                  update((draft) => {
                    draft.event.location = e.target.value;
                  })
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Address</span>
              <input
                className="input"
                value={inv.event.address}
                onChange={(e) =>
                  update((draft) => {
                    draft.event.address = e.target.value;
                  })
                }
              />
            </label>
            <label className="field">
              <span className="field-label">Note</span>
              <textarea
                className="input textarea"
                rows={3}
                value={inv.event.description}
                onChange={(e) =>
                  update((draft) => {
                    draft.event.description = e.target.value;
                  })
                }
              />
            </label>
          </section>

          <section className="m-panel">
            <h2 tabIndex={-1} ref={(node) => { headings.current.advanced = node; }}>Advanced options</h2>
            <EventVisibilityToggle
              value={inv.settings.visibility ?? 'link-only'}
              idPrefix={`card-editor-visibility-${inv.id}`}
              onChange={(visibility) => update((draft) => { draft.settings.visibility = visibility; })}
            />
            {inv.settings.visibility === 'private' ? (
              <p className={styles.fieldHelp}>Add guests and share only their signed personal invitation links.</p>
            ) : null}
            {inv.settings.visibility === 'public' ? (
              <div className="event-discovery-settings">
                <p className={styles.fieldHelp}>Anyone can discover and open a public event. Search shows only its title, date, host and approximate area, but the invitation page shows the full Address field. Leave Address blank or use a venue you are comfortable sharing publicly.</p>
                <label className="field">
                  <span className="field-label">Public area</span>
                  <input className="input" maxLength={100} placeholder="e.g. East Village, New York" value={inv.discoverability?.area ?? ''} onChange={(event) => update((draft) => { draft.discoverability = { ...draft.discoverability, area: event.target.value.slice(0, 100) }; })} />
                </label>
                <button type="button" className="btn btn-ghost btn-small" onClick={useVenueLocation}>Set approximate venue location</button>
                {locationNotice ? <p className={styles.fieldHelp} role="status">{locationNotice}</p> : null}
                {typeof inv.discoverability?.latitude !== 'number' || typeof inv.discoverability?.longitude !== 'number' ? <p className={styles.fieldHelp}>Use this at the venue. Gatherly rounds the location and does not show its coordinates.</p> : null}
              </div>
            ) : null}
            <p>Edit portraits, photos, envelope artwork and RSVP settings in the full editor.</p>
            <Link
              href={fullEditorHref}
              prefetch={false}
              className="btn btn-ghost"
              onNavigate={(event) => {
                event.preventDefault();
                void afterSave(fullEditorHref);
              }}
            >
              Open full editor
            </Link>
          </section>
        </div>
      </div>

      {zoom ? (
        <div
          ref={dialogRef}
          className="m-edit-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Edit card on canvas"
          onClick={() => setZoom(false)}
        >
          <div className={`m-edit-overlay-inner ${styles.dialogBody} ${styles.canvasEditor}`} onClick={(e) => e.stopPropagation()}>
            <header className={styles.canvasHeader}>
              <button ref={closeRef} type="button" className={styles.canvasClose} onClick={() => setZoom(false)} aria-label="Close card editor">×</button>
              <span>Edit on card</span>
              <EditorSaveFeedback status={status} retry={retry} className="m-edit-live" />
            </header>
            {canvasStage}
            {canvasTools}
            {canvasContext}
          </div>
        </div>
      ) : null}
    </main>
  );
}
