'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import EditorSaveFeedback from '@/components/EditorSaveFeedback';
import InvitationCard from '@/components/InvitationCard';
import { useInvitationEditor } from '@/components/useInvitationEditor';
import PlanBadge from '@/components/PlanBadge';
import {
  DESIGNS,
  defaultBackdrop,
  defaultCard,
  defaultEnvelope,
  getDesign,
} from '@/lib/designs';
import { designAllowed, designsOnPlan, type PlanKey } from '@/lib/plan-caps';
import type { Invitation } from '@/lib/types';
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
  const { inv, update, status, retry, leaving, afterSave } = useInvitationEditor(initial, 700);
  const [zoom, setZoom] = useState(false);
  const [section, setSection] = useState<Section | ''>('');
  const [adjustingLayerId, setAdjustingLayerId] = useState<string | null>(null);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [designFilter, setDesignFilter] = useState('');
  const invitationHref = `/app/i/${inv.id}`;
  const done = () => void afterSave(`${invitationHref}?guide=open`);
  const fullEditorHref = `/create?id=${encodeURIComponent(inv.id)}`;
  const fieldId = useId();
  const headings = useRef<Partial<Record<Section, HTMLHeadingElement | null>>>({});
  const railRef = useRef<HTMLElement>(null);
  const layerInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const focusBack = useRef<HTMLElement | null>(null);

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
        layers: draft.card.layers.map((layer) => ({
          ...layer,
          color: design.card.ink,
          font: thin.has(layer.name) ? design.heading : design.body,
        })),
      };
      draft.envelope = {
        ...defaultEnvelope(design),
        enabled: draft.envelope.enabled,
        openAnimation: draft.envelope.openAnimation ?? 'classic',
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

  return (
    <main className={`m-page m-page-editor ${styles.page}`}>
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
                ? `The Note plan opens the first ${designsOnPlan(plan)} designs; the ◆ mark picks out the rest, which a larger plan opens.`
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
              {DESIGNS.map((design, index) => {
                if (designFilter.trim() && !design.name.toLowerCase().includes(designFilter.trim().toLowerCase())) return null;
                // The design already on the card stays pickable, so a downgraded
                // account is never locked out of its own invitation.
                const locked = !designAllowed(plan, index) && inv.designSlug !== design.slug;
                return (
                  <button
                    key={design.slug}
                    type="button"
                    className={`design-chip ${inv.designSlug === design.slug ? 'is-active' : ''} ${locked ? 'is-locked' : ''}`}
                    onClick={() => {
                      if (!locked) applyDesign(design.slug);
                    }}
                    disabled={locked}
                    aria-disabled={locked}
                    aria-pressed={inv.designSlug === design.slug}
                    title={locked ? `${design.name} — available on Letter` : design.blurb}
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
                    {locked ? <PlanBadge /> : null}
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
          aria-label="Card preview"
          onClick={() => setZoom(false)}
        >
          <div className={`m-edit-overlay-inner ${styles.dialogBody}`} onClick={(e) => e.stopPropagation()}>
            <InvitationCard inv={inv} onLayerClick={jumpToLayer} />
            <p className="m-edit-hint">Tap a line to edit it</p>
            <button
              ref={closeRef}
              type="button"
              className={`btn btn-ghost ${styles.closePreview}`}
              onClick={() => setZoom(false)}
            >
              Close preview
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
