'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CopyFallback from '@/components/CopyFallback';
import { useCopy } from '@/components/useCopy';
import {
  autoSeat,
  chairPoints,
  markSeated,
  markUnseated,
  newTable,
  newVenueItem,
  partySize,
  placeGuest,
  removeTable,
  reseatDrifted,
  resizeTable,
  resolveSeating,
  seatingDrift,
  seatedGuestIds,
  tableLoad,
  tableParties,
  usableSeats,
} from '@/lib/seating';
import type { SeatMode } from '@/lib/seating';
import type { Invitation, SeatShape, SeatingPlan, VenueItem, VenueShape } from '@/lib/types';

type Status = 'saved' | 'saving' | 'retrying' | 'failed';

const SHAPES: { id: SeatShape; label: string }[] = [
  { id: 'round', label: 'Round' },
  { id: 'long', label: 'Long' },
  { id: 'square', label: 'Square' },
];

const VENUE_SHAPES: { id: VenueShape; label: string }[] = [
  { id: 'rect', label: 'Block' },
  { id: 'round', label: 'Round' },
  { id: 'soft', label: 'Soft' },
];

const VENUE_PRESETS: { label: string; shape: VenueShape; w: number; h: number }[] = [
  { label: 'Stage', shape: 'rect', w: 44, h: 12 },
  { label: 'Dance floor', shape: 'rect', w: 32, h: 22 },
  { label: 'Bar', shape: 'soft', w: 28, h: 8 },
  { label: 'Buffet', shape: 'soft', w: 24, h: 8 },
  { label: 'Entrance', shape: 'round', w: 14, h: 9 },
  { label: 'Area', shape: 'rect', w: 24, h: 14 },
];

type Selection = { kind: 'table' | 'item'; id: string } | null;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** A refusal that asking again will not change: a 4xx, bar a timeout or a rate limit. */
const permanent = (status: number) => status >= 400 && status < 500 && status !== 408 && status !== 429;

function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => word && !/^[&+]?$/.test(word));
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

/** A chair can outlive its guest; this is what it says then. */
const UNKNOWN_GUEST = 'Unknown guest';

/** The exact body the seating API takes, so an untouched plan never re-saves. */
const payload = (plan: SeatingPlan) =>
  JSON.stringify({
    tables: plan.tables,
    items: plan.items ?? [],
    snapshot: plan.snapshot ?? {},
    finalized: Boolean(plan.finalized),
  });

/**
 * The seating plan for the phone: arrange the room by dragging tables and venue
 * items, name the tables, seat each party from a menu and publish the plan.
 */
export default function AppSeatingPlan({ initial }: { initial: Invitation }) {
  const byId = useMemo(
    () => new Map(initial.guests.map((guest) => [guest.id, guest])),
    [initial.guests],
  );
  const [plan, setPlan] = useState<SeatingPlan>(() => resolveSeating(initial.seating, byId));
  const [status, setStatus] = useState<Status>('saved');
  const [attempt, setAttempt] = useState<{ guestId: string; tableId: string } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [seatMode, setSeatMode] = useState<SeatMode>('balanced');
  const [copied, setCopied] = useState(false);
  const { copy: clipboardCopy, outcome: copyOutcome, clear: clearCopy } = useCopy();
  const floorRef = useRef<HTMLDivElement>(null);
  const floorScroll = useRef<HTMLDivElement>(null);
  const sideRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    kind: 'table' | 'item';
    id: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const lastSaved = useRef(payload(plan));
  const latest = useRef(plan);
  latest.current = plan;
  /** The body already handed to a keepalive flush, so a hide and an unmount send it once. */
  const flushed = useRef<string | null>(null);

  const items = useMemo(() => plan.items ?? [], [plan.items]);
  const attending = useMemo(
    () => initial.guests.filter((guest) => guest.status === 'yes'),
    [initial.guests],
  );
  const seated = useMemo(() => seatedGuestIds(plan), [plan]);
  const unseated = attending.filter((guest) => !seated.has(guest.id));
  const totalSeats = plan.tables.reduce((sum, table) => sum + table.seats, 0);
  const totalHeads = attending.reduce((sum, guest) => sum + partySize(guest), 0);
  const awaiting = initial.guests.filter((guest) => guest.status === 'invited').length;
  const selectedTable =
    selected?.kind === 'table' ? plan.tables.find((table) => table.id === selected.id) ?? null : null;
  const selectedItem =
    selected?.kind === 'item' ? items.find((item) => item.id === selected.id) ?? null : null;
  // A reply that changed size after the party was seated: the host needs to
  // see it here too, or the phone plan would silently hide a party overhang.
  const drift = useMemo(() => seatingDrift(plan, initial.guests), [plan, initial.guests]);

  const guidance = useMemo(() => {
    if (!attending.length) {
      return 'No one has accepted yet. Parties appear here as replies come in.';
    }
    if (!plan.tables.length) {
      return 'Add a table, then send each party to it. The plan saves as you go.';
    }
    if (unseated.length) {
      const chairs = unseated.length === 1 ? 'guest still needs' : 'guests still need';
      return `${unseated.length} attending ${chairs} a chair. Seat everyone to fill the room, or pick a table party by party.`;
    }
    if (drift.length) {
      return 'Everyone is seated, but some parties changed size after you placed them. Reseat them, then mark the plan final.';
    }
    if (awaiting) {
      return plan.finalized
        ? `Seated guests can see their table. ${awaiting} ${awaiting === 1 ? 'guest has' : 'guests have'} not replied yet — seat them when they do.`
        : `${awaiting} ${awaiting === 1 ? 'guest has' : 'guests have'} not replied yet. Mark the plan final when the last replies arrive.`;
    }
    return plan.finalized
      ? 'The plan is final. Each guest sees their table on the invitation.'
      : 'Everyone who replied has a chair. Mark the plan final when you are happy.';
  }, [attending.length, plan.tables.length, plan.finalized, unseated.length, awaiting, drift.length]);

    useEffect(() => {
    const body = payload(plan);
    if (body === lastSaved.current) return;
    setStatus('saving');
    let cancelled = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;

    // A failed save keeps trying with a growing pause. The next edit starts a
    // fresh chain, so the retry always carries the newest plan.
    const run = async () => {
      let again = false;
      try {
        const res = await fetch(`/api/invitations/${initial.id}/seating`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body,
        });
        if (res.ok) {
          lastSaved.current = body;
          setStatus('saved');
        } else if (permanent(res.status)) {
          // A plan the server refuses will be refused again; say so instead
          // of looping on it.
          setStatus('failed');
        } else {
          setStatus('retrying');
          again = true;
        }
      } catch {
        setStatus('retrying');
        again = true;
      }
      if (cancelled || !again) return;
      attempt += 1;
      timer = setTimeout(run, Math.min(15000, 800 * 2 ** (attempt - 1)));
    };
    timer = setTimeout(run, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [plan, initial.id]);

  // A hidden page, or one an in-app link is about to replace, is one the
  // browser may discard: send what the debounce has not.
  const flush = useCallback(() => {
    const body = payload(latest.current);
    if (body === lastSaved.current || flushed.current === body) return;
    flushed.current = body;
    void fetch(`/api/invitations/${initial.id}/seating`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    })
      .then((res) => {
        if (res.ok) lastSaved.current = body;
        else flushed.current = null;
      })
      .catch(() => {
        // Still unsent, so let the next hide or unmount try again.
        flushed.current = null;
      });
  }, [initial.id]);

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', flush);
    };
  }, [flush]);

  // An in-app link unmounts the page without hiding it.
  useEffect(() => () => flush(), [flush]);

  // A table picked from the list is brought into view, so editing never leaves
  // you looking at an empty corner of the room. A drag is left alone: the
  // finger is already on the table, and panning would fight it.
  useEffect(() => {
    const view = floorScroll.current;
    if (!selected || !view || drag.current) return;
    const node = Array.from(
      floorRef.current?.querySelectorAll<HTMLElement>('[data-floor-id]') ?? [],
    ).find((element) => element.dataset.floorId === selected.id);
    if (!node) return;
    view.scrollTo({
      left: Math.max(0, node.offsetLeft + node.offsetWidth / 2 - view.clientWidth / 2),
      top: Math.max(0, node.offsetTop + node.offsetHeight / 2 - view.clientHeight / 2),
      behavior: 'smooth',
    });
  }, [selected]);

  // A table picked from the list further down is brought up to the plan and
  // its editor, so the tap never leaves you looking at the list it came from.
  function editFromList(tableId: string) {
    setSelected({ kind: 'table', id: tableId });
    setHint(null);
    sideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Every edit reads the latest plan inside the updater, so two quick taps
  // (a chair added while a party is seated) cannot undo each other.
  function seatAt(guestId: string, tableId: string, chair = 0) {
    const guest = byId.get(guestId);
    const size = guest ? partySize(guest) : 1;
    setPlan((prev) => {
      const placed = placeGuest(prev, guestId, tableId || null, chair, size);
      const landed = placed.tables.some((table) => table.chairs.includes(guestId));
      return landed ? markSeated(placed, guestId, size) : markUnseated(placed, guestId);
    });
    setAttempt(tableId ? { guestId, tableId } : null);
    setHint(null);
  }

  // A party that no table could take stays unseated; say so rather than leaving
  // the menu silently back on "Unseated".
  const stranded =
    attempt &&
    byId.has(attempt.guestId) &&
    !plan.tables.some(
      (table) => table.id === attempt.tableId && table.chairs.includes(attempt.guestId),
    )
      ? attempt
      : null;
  const strandedSize = stranded ? partySize(byId.get(stranded.guestId)!) : 1;

  function addTable() {
    const table = newTable(plan.tables.length);
    setPlan((prev) => ({ ...prev, tables: [...prev.tables, table] }));
    setSelected({ kind: 'table', id: table.id });
  }

  function addItem(preset: (typeof VENUE_PRESETS)[number]) {
    const item = newVenueItem(items.length, preset);
    setPlan((prev) => ({ ...prev, items: [...(prev.items ?? []), item] }));
    setSelected({ kind: 'item', id: item.id });
  }

  function changeSeats(tableId: string, delta: number) {
    setPlan((prev) => {
      const table = prev.tables.find((option) => option.id === tableId);
      return table ? resizeTable(prev, tableId, table.seats + delta) : prev;
    });
  }

  function changeTable(tableId: string, patch: Partial<SeatingPlan['tables'][number]>) {
    setPlan((prev) => ({
      ...prev,
      tables: prev.tables.map((table) => (table.id === tableId ? { ...table, ...patch } : table)),
    }));
  }

  function changeItem(itemId: string, patch: Partial<VenueItem>) {
    setPlan((prev) => ({
      ...prev,
      items: (prev.items ?? []).map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      ),
    }));
  }

  function reseatChanged() {
    setPlan((prev) => reseatDrifted(prev, initial.guests));
    setHint('Parties are back on the rail where a table no longer has the chairs they need.');
  }

  /**
   * A finger drags a table or a venue item across the room. The move is only
   * taken once the finger has travelled a few pixels, so a tap still selects
   * and a chair is still a chair.
   */
  function beginMove(
    e: React.PointerEvent<HTMLElement>,
    kind: 'table' | 'item',
    id: string,
    x: number,
    y: number,
  ) {
    if ((e.target as HTMLElement).closest('button, select, input, a, label')) return;
    const floor = floorRef.current?.getBoundingClientRect();
    if (!floor) return;
    setSelected({ kind, id });
    setHint(null);
    const start = {
      kind,
      id,
      startX: e.clientX,
      startY: e.clientY,
      x,
      y,
      w: floor.width,
      h: floor.height,
    };
    drag.current = start;
    let moved = false;

    const move = (ev: globalThis.PointerEvent) => {
      if (!drag.current) return;
      const dx = ev.clientX - start.startX;
      const dy = ev.clientY - start.startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      moved = true;
      setMoving(id);
      const nx = Math.round(clamp(start.x + (dx / start.w) * 100, 6, 94) * 10) / 10;
      const ny = Math.round(clamp(start.y + (dy / start.h) * 100, 8, 90) * 10) / 10;
      setPlan((prev) =>
        kind === 'table'
          ? {
              ...prev,
              tables: prev.tables.map((table) =>
                table.id === id ? { ...table, x: nx, y: ny } : table,
              ),
            }
          : {
              ...prev,
              items: (prev.items ?? []).map((item) =>
                item.id === id ? { ...item, x: nx, y: ny } : item,
              ),
            },
      );
    };
    const up = () => {
      drag.current = null;
      setMoving(null);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  async function copyPlan() {
    const tables = plan.tables.map((table) => {
      const names = tableParties(table).map((id) => {
        const guest = byId.get(id);
        return guest ? `${guest.name} (${partySize(guest)})` : UNKNOWN_GUEST;
      });
      return `${table.name} — ${tableLoad(table)} of ${table.seats}\n${names.length ? names.map((name) => `  ${name}`).join('\n') : '  empty'}`;
    });
    const venue = items.length ? [`Room: ${items.map((item) => item.label).join(', ')}`] : [];
    const spare = unseated.length ? [`Unseated — ${unseated.map((guest) => guest.name).join(', ')}`] : [];
    clearCopy();
    const result = await clipboardCopy(
      `${initial.event.title}\n\n${[...tables, ...venue, ...spare].join('\n\n')}`,
    );
    if (result?.outcome === 'copied') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <main className="m-page m-page-seating">
      <Link href={`/app/i/${initial.id}`} className="m-back">
        ‹ Invitation
      </Link>

      <header className="m-head">
        <p className="m-eyebrow">Seating</p>
        <h1 className="m-title">The room</h1>
        <p className="m-sub">
          {plan.tables.length} {plan.tables.length === 1 ? 'table' : 'tables'} · {totalSeats} chairs
          {items.length ? ` · ${items.length} venue ${items.length === 1 ? 'item' : 'items'}` : null} ·{' '}
          {totalHeads} attending
        </p>
        <span className={`m-edit-live is-${status}`}>
          {status === 'saved'
            ? 'Saved'
            : status === 'saving'
              ? 'Saving…'
              : status === 'retrying'
                ? 'Not saved — retrying…'
                : 'Not saved'}
        </span>
      </header>

      <p className="m-note">{guidance}</p>

      {drift.length ? (
        <section className="m-panel">
          <p>
            {drift.length === 1 ? 'One party has' : `${drift.length} parties have`} changed since you
            seated them:{' '}
            {drift
              .slice(0, 3)
              .map((entry) => `${entry.guest.name} (${entry.held}→${entry.now})`)
              .join(', ')}
            .
          </p>
          <button type="button" className="btn btn-ghost btn-small" onClick={reseatChanged}>
            Reseat them
          </button>
        </section>
      ) : null}

      {stranded ? (
        <p className="m-error">
          That table has no {strandedSize === 1 ? 'free chair' : `run of ${strandedSize} free chairs`}.
          Add chairs or pick another table.
        </p>
      ) : null}

      <div className="m-plan-wrap">
      <div className="m-plan">
      <section className="m-panel m-plan-room">
        <div className="m-panel-head">
          <h2>The room</h2>
          <span className="m-table-load">
            {plan.tables.length} {plan.tables.length === 1 ? 'table' : 'tables'}
          </span>
        </div>

        {attending.length ? (
          <div className="m-tray">
            {picked ? (
              <p className="m-tray-picked">
                <span>
                  Seating {byId.get(picked)?.name ?? 'that party'} — tap a chair, or a free
                  chair ringed in gold.
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => setPicked(null)}
                >
                  Stop
                </button>
              </p>
            ) : null}
            <div className="m-chips">
              {unseated.length ? (
                unseated.map((guest) => (
                  <button
                    key={guest.id}
                    type="button"
                    className={`m-chip${picked === guest.id ? ' is-picked' : ''}`}
                    aria-pressed={picked === guest.id}
                    onClick={() => {
                      setPicked(picked === guest.id ? null : guest.id);
                      setHint(null);
                    }}
                  >
                    {guest.name}
                    <span>{partySize(guest)}</span>
                  </button>
                ))
              ) : (
                <span className="m-tray-done">Everyone has a chair.</span>
              )}
            </div>
          </div>
        ) : null}

        {plan.tables.length === 0 && !items.length ? (
          <p>The room is empty. Add a table and it is drawn here.</p>
        ) : (
          <div className="m-floor-scroll" ref={floorScroll}>
            <div className="m-floor" ref={floorRef}>
              {items.map((item) => (
                <div
                  key={item.id}
                  className={[
                    'venue-item',
                    selected?.kind === 'item' && selected.id === item.id ? 'is-selected' : '',
                    moving === item.id ? 'is-moving' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  data-shape={item.shape}
                  data-floor-id={item.id}
                  style={{
                    left: `${item.x}%`,
                    top: `${item.y}%`,
                    width: `${item.w}%`,
                    height: `${item.h}%`,
                    transform: `translate(-50%, -50%) rotate(${item.rotation}deg)`,
                  }}
                  onPointerDown={(e) => beginMove(e, 'item', item.id, item.x, item.y)}
                >
                  <span>{item.label}</span>
                </div>
              ))}

              {plan.tables.map((table) => {
                const names = tableParties(table).map(
                  (id) => byId.get(id)?.name ?? UNKNOWN_GUEST,
                );
                const points = chairPoints(table);
                return (
                  <div
                    key={table.id}
                    className={[
                      'seat-table',
                      `is-${table.shape}`,
                      selected?.kind === 'table' && selected.id === table.id ? 'is-selected' : '',
                      moving === table.id ? 'is-moving' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{
                      left: `${table.x}%`,
                      top: `${table.y}%`,
                      transform: `translate(-50%, -50%) rotate(${table.rotation ?? 0}deg)`,
                    }}
                    data-floor-id={table.id}
                    onPointerDown={(e) => beginMove(e, 'table', table.id, table.x, table.y)}
                  >
                    <span className="seat-table-name">{table.name}</span>
                    <span className="seat-table-load">
                      {tableLoad(table)}
                      <span className="seat-table-of"> / {table.seats}</span>
                    </span>
                    <span className="seat-table-parties">
                      {names.length ? names.join(', ') : 'Every chair free'}
                    </span>

                    {table.chairs.map((occupantId, index) => {
                      const guest = occupantId ? byId.get(occupantId) : null;
                      // Taken, but by a guest who is no longer on the list.
                      const orphan = Boolean(occupantId) && !guest;
                      const previous =
                        table.chairs[(index - 1 + table.chairs.length) % table.chairs.length];
                      const continued = Boolean(occupantId) && previous === occupantId;
                      const held = index >= usableSeats(table);
                      const who = held
                        ? 'held spare'
                        : guest?.name ?? (orphan ? 'unknown guest' : 'empty');
                      const point = points[index];
                      return (
                        <button
                          key={index}
                          type="button"
                          disabled={held}
                          className={[
                            'seat-chair',
                            occupantId ? 'is-taken' : '',
                            orphan ? 'is-orphan' : '',
                            continued ? 'is-continued' : '',
                            held ? 'is-spare' : '',
                            !occupantId && !held && picked ? 'is-open' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          style={{ left: `${point.left}%`, top: `${point.top}%` }}
                          aria-label={`${table.name}, chair ${index + 1}, ${who}`}
                          onClick={() => {
                            if (occupantId) {
                              seatAt(occupantId, '');
                              return;
                            }
                            if (!picked) {
                              setHint('Pick a party above, then tap a chair.');
                              return;
                            }
                            seatAt(picked, table.id, index);
                          }}
                        >
                          {occupantId
                            ? continued
                              ? '·'
                              : guest
                                ? initials(guest.name)
                                : '?'
                            : held
                              ? '–'
                              : index + 1}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <p className="m-note">
          {hint ??
            (picked
              ? `Tap a chair to seat ${byId.get(picked)?.name ?? 'that party'} — tap a taken chair to lift them out.`
              : (
                  <>
                    <span className="m-floor-hint-narrow">Swipe the room to see all of it. </span>
                    Drag a table or a venue item to move it. Tap a party above, then tap a chair.
                  </>
                ))}
        </p>
      </section>

      <div className="m-plan-side" ref={sideRef}>
        {selectedTable ? (
        <section className="m-panel">
          <div className="m-panel-head">
            <h2>{selectedTable.name}</h2>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => setSelected(null)}
            >
              Done
            </button>
          </div>

          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="input"
              value={selectedTable.name}
              onChange={(e) => changeTable(selectedTable.id, { name: e.target.value })}
            />
          </label>

          <div className="field">
            <span className="field-label">Shape</span>
            <div className="seg">
              {SHAPES.map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  className={selectedTable.shape === shape.id ? 'is-on' : ''}
                  onClick={() => changeTable(selectedTable.id, { shape: shape.id })}
                >
                  {shape.label}
                </button>
              ))}
            </div>
          </div>

          <div className="m-table-tools">
            <button
              type="button"
              className="m-step"
              aria-label={`One fewer chair at ${selectedTable.name}`}
              disabled={selectedTable.seats <= 2}
              onClick={() => changeSeats(selectedTable.id, -1)}
            >
              −
            </button>
            <span className="m-table-seats">{selectedTable.seats} chairs</span>
            <button
              type="button"
              className="m-step"
              aria-label={`One more chair at ${selectedTable.name}`}
              disabled={selectedTable.seats >= 20}
              onClick={() => changeSeats(selectedTable.id, 1)}
            >
              +
            </button>
          </div>

          <label className="range-field">
            <span className="range-head">
              <span className="field-label">Rotation</span>
              <span className="range-value">{selectedTable.rotation ?? 0}°</span>
            </span>
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              value={selectedTable.rotation ?? 0}
              onChange={(e) => changeTable(selectedTable.id, { rotation: Number(e.target.value) })}
            />
          </label>

          <label className="range-field">
            <span className="range-head">
              <span className="field-label">Held spare</span>
              <span className="range-value">{selectedTable.spare ?? 0}</span>
            </span>
            <input
              type="range"
              min={0}
              max={2}
              step={1}
              value={selectedTable.spare ?? 0}
              onChange={(e) => changeTable(selectedTable.id, { spare: Number(e.target.value) })}
            />
          </label>

          <div className="m-table-tools">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => {
                setPlan((prev) => removeTable(prev, selectedTable.id));
                setSelected(null);
              }}
            >
              Remove table
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() =>
                setPlan((prev) => ({
                  ...prev,
                  tables: prev.tables.map((table) =>
                    table.id === selectedTable.id
                      ? { ...table, chairs: table.chairs.map(() => null) }
                      : table,
                  ),
                }))
              }
            >
              Clear every seat
            </button>
          </div>
        </section>
      ) : null}

      {selectedItem ? (
        <section className="m-panel">
          <div className="m-panel-head">
            <h2>{selectedItem.label}</h2>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => setSelected(null)}
            >
              Done
            </button>
          </div>

          <label className="field">
            <span className="field-label">Label</span>
            <input
              className="input"
              value={selectedItem.label}
              onChange={(e) => changeItem(selectedItem.id, { label: e.target.value })}
            />
          </label>

          <div className="field">
            <span className="field-label">Shape</span>
            <div className="seg">
              {VENUE_SHAPES.map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  className={selectedItem.shape === shape.id ? 'is-on' : ''}
                  onClick={() => changeItem(selectedItem.id, { shape: shape.id })}
                >
                  {shape.label}
                </button>
              ))}
            </div>
          </div>

          <label className="range-field">
            <span className="range-head">
              <span className="field-label">Width</span>
              <span className="range-value">{Math.round(selectedItem.w)}%</span>
            </span>
            <input
              type="range"
              min={6}
              max={96}
              step={1}
              value={selectedItem.w}
              onChange={(e) => changeItem(selectedItem.id, { w: Number(e.target.value) })}
            />
          </label>

          <label className="range-field">
            <span className="range-head">
              <span className="field-label">Depth</span>
              <span className="range-value">{Math.round(selectedItem.h)}%</span>
            </span>
            <input
              type="range"
              min={4}
              max={60}
              step={1}
              value={selectedItem.h}
              onChange={(e) => changeItem(selectedItem.id, { h: Number(e.target.value) })}
            />
          </label>

          <label className="range-field">
            <span className="range-head">
              <span className="field-label">Rotation</span>
              <span className="range-value">{selectedItem.rotation}°</span>
            </span>
            <input
              type="range"
              min={-180}
              max={180}
              step={1}
              value={selectedItem.rotation}
              onChange={(e) => changeItem(selectedItem.id, { rotation: Number(e.target.value) })}
            />
          </label>

          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              setPlan((prev) => ({
                ...prev,
                items: (prev.items ?? []).filter((item) => item.id !== selectedItem.id),
              }));
              setSelected(null);
            }}
          >
            Remove item
          </button>
        </section>
        ) : null}

        <section className="m-panel">
          <div className="m-panel-head">
            <h2>Plan</h2>
            <button type="button" className="btn btn-ghost btn-small" onClick={addTable}>
              Add table
            </button>
          </div>

          <label className="field">
            <span className="field-label">How to seat everyone</span>
            <select
              className="m-select"
              aria-label="How to seat everyone"
              value={seatMode}
              onChange={(e) => setSeatMode(e.target.value as SeatMode)}
            >
              <option value="balanced">Balanced tables</option>
              <option value="grouped">Groups together</option>
            </select>
          </label>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!plan.tables.length || !attending.length}
            onClick={() => {
              setPlan((prev) => autoSeat(prev.tables, attending, seatMode));
              setAttempt(null);
              setHint(null);
            }}
          >
            Seat everyone
          </button>

          <div className="m-table-tools">
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={copyPlan}
              disabled={!plan.tables.length}
            >
              {copied ? 'Copied' : 'Copy plan'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => window.print()}
            >
              Print
            </button>
            <Link
              className="btn btn-ghost btn-small"
              href={`/i/${initial.id}`}
              target="_blank"
              rel="noreferrer"
            >
              View invitation
            </Link>
          </div>
          {copyOutcome && copyOutcome.outcome === 'failed' ? (
            <CopyFallback outcome={copyOutcome} />
          ) : null}
          <span className="sr-only" role="status">
            {copyOutcome && copyOutcome.outcome === 'copied' ? 'Seating plan copied' : ''}
          </span>
        </section>
      </div>
      </div>
      </div>

      <section className="m-panel">
        <div className="m-panel-head">
          <h2>Tables</h2>
          <span className="m-table-load">{totalSeats} chairs</span>
        </div>

        <label className="field">
          <span className="field-label">Venue item</span>
          <select
            className="m-select"
            aria-label="Add a venue item"
            value=""
            onChange={(e) => {
              const preset = VENUE_PRESETS.find((option) => option.label === e.target.value);
              if (preset) addItem(preset);
              e.currentTarget.value = '';
            }}
          >
            <option value="">Add a venue item…</option>
            {VENUE_PRESETS.map((preset) => (
              <option key={preset.label} value={preset.label}>
                {preset.label}
              </option>
            ))}
          </select>
        </label>

        {plan.tables.length === 0 ? (
          <p>No tables yet. Add a table, then send each party to it.</p>
        ) : (
          plan.tables.map((table) => {
            const names = tableParties(table)
              .map((id) => byId.get(id)?.name)
              .filter(Boolean);
            return (
              <div
                className={`m-table-card${selected?.kind === 'table' && selected.id === table.id ? ' is-selected' : ''}`}
                key={table.id}
              >
                <div className="m-table-head">
                  <strong>{table.name}</strong>
                  <span className="m-table-load">
                    {tableLoad(table)} / {table.seats}
                  </span>
                </div>
                <p className="m-table-names">{names.length ? names.join(', ') : 'Every chair free'}</p>
                <div className="m-table-tools">
                  <button
                    type="button"
                    className="m-step"
                    aria-label={`One fewer chair at ${table.name}`}
                    disabled={table.seats <= 2}
                    onClick={() => changeSeats(table.id, -1)}
                  >
                    −
                  </button>
                  <span className="m-table-seats">{table.seats} chairs</span>
                  <button
                    type="button"
                    className="m-step"
                    aria-label={`One more chair at ${table.name}`}
                    disabled={table.seats >= 20}
                    onClick={() => changeSeats(table.id, 1)}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => editFromList(table.id)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => {
                      setPlan((prev) => removeTable(prev, table.id));
                      if (selected?.kind === 'table' && selected.id === table.id) setSelected(null);
                    }}
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })
        )}

      </section>

      <section className="m-panel">
        <h2>{plan.finalized ? 'Seating is final' : 'Seats hidden from guests'}</h2>
        <p>
          {plan.finalized
            ? 'Guests see their table on the invitation.'
            : 'Guests see no table on the invitation until you mark the plan final.'}
        </p>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={!plan.tables.length}
          onClick={() => setPlan((prev) => ({ ...prev, finalized: !prev.finalized }))}
        >
          {plan.finalized ? 'Stop showing seating' : 'Mark seating final'}
        </button>
      </section>

      <section className="m-group">
        <h2 className="m-group-title">Parties · {attending.length}</h2>
        {attending.length === 0 ? (
          <div className="m-empty">
            <h2>No replies yet</h2>
            <p>Only guests who said yes are seated. Their replies appear here.</p>
          </div>
        ) : (
          <ul className="m-guests">
            {attending.map((guest) => {
              const table = plan.tables.find((option) => option.chairs.includes(guest.id));
              const size = partySize(guest);
              return (
                <li key={guest.id} className="m-guest-row">
                  <button
                    type="button"
                    className={`m-party-pick${picked === guest.id ? ' is-picked' : ''}`}
                    aria-pressed={picked === guest.id}
                    onClick={() => {
                      setPicked(picked === guest.id ? null : guest.id);
                      setHint(null);
                    }}
                  >
                    {guest.name}
                    <small>
                      {size} {size === 1 ? 'chair' : 'chairs'}
                    </small>
                  </button>
                  <span className="m-guest-controls">
                    <select
                      className="m-select"
                      aria-label={`Table for ${guest.name}`}
                      value={table?.id ?? ''}
                      onChange={(e) => seatAt(guest.id, e.target.value)}
                    >
                      <option value="">Unseated</option>
                      {plan.tables.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                        </option>
                      ))}
                    </select>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
