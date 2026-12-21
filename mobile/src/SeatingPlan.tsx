import { fetchWithDeadline } from './fetch-with-deadline';
import InlineFeedback from './InlineFeedback';
import { ContentSkeleton } from './WorkspaceMotion';
import DirectionalChevron from './DirectionalChevron';
import WorkspaceIcon, { type WorkspaceIconName } from './WorkspaceIcon';
import { FloatingBackFrame, floatingBackSpacing } from './FloatingInvitationFrame';
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Alert, BackHandler, KeyboardAvoidingView, PanResponder, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { apiOrigin, ApiError } from './api';
import { workspaceTheme as theme } from './workspace-theme';

type Shape = 'round' | 'long' | 'square';
type Table = { id: string; name: string; shape: Shape; seats: number; x: number; y: number;
  chairs: (string | null)[]; rotation?: number; spare?: number };
type Item = { id: string; label: string; shape: 'rect' | 'round' | 'soft';
  x: number; y: number; w: number; h: number; rotation: number };
type Plan = { tables: Table[]; items?: Item[]; snapshot?: Record<string, number>; finalized?: boolean; updatedAt?: string };
type Guest = { id: string; name: string; status: string; approvalStatus?: string;
  adults: number; children: number; plusOnes: number; tag?: string; companionOf?: string };
type ResponseData = { seating: Plan; guests: Guest[]; allowed: boolean; plan: string; error?: string };
type Selection = { kind: 'table' | 'item'; id: string } | null;
type Props = { id: string; token: string; onBack: () => void; onExpired: () => void };
const c = theme.colors;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const uid = (prefix: string) => prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const confirmed = (g: Guest) => g.status === 'yes' && (!g.approvalStatus || g.approvalStatus === 'approved');
const size = (g: Guest) => Math.max(1, (g.adults || 0) + (g.children || 0), 1 + (g.plusOnes || 0));
const used = (t: Table) => t.chairs.filter(Boolean).length;
const capacity = (t: Table) => Math.max(1, t.seats - Math.min(t.spare || 0, t.seats - 1));
const payload = (p: Plan) => JSON.stringify({ tables: p.tables, items: p.items || [], snapshot: p.snapshot || {}, finalized: !!p.finalized });
const FLOOR_WIDTH = 740, FLOOR_HEIGHT = 540;
function chairPoint(shape: Shape, seats: number, index: number) {
  if (shape === 'long') {
    const top = Math.ceil(seats / 2), bottom = seats - top;
    return index < top
      ? { left: (index + 1) / (top + 1) * 100, top: -6 }
      : { left: (index + 1 - top) / (bottom + 1) * 100, top: 106 };
  }
  const angle = (-90 + 360 / seats * index) * Math.PI / 180;
  return { left: 50 + 53 * Math.cos(angle), top: 50 + 53 * Math.sin(angle) };
}
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]?.toUpperCase() || '').join('');

async function request(id: string, token: string, body?: object, signal?: AbortSignal): Promise<ResponseData> {
  let response: Response;
  try {
    response = await fetchWithDeadline(apiOrigin() + '/api/mobile/invitations/' + encodeURIComponent(id) + '/seating', {
      method: body ? 'PUT' : 'GET', signal,
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token,
        ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (problem) {
    if (signal?.aborted) throw problem;
    throw new Error('Could not reach Gatherly. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null) as ResponseData | null;
  if (!response.ok) throw new ApiError(data?.error || 'Could not update seating.', response.status);
  if (!data?.seating || !Array.isArray(data.guests)) throw new Error('Unexpected seating response.');
  return data;
}

/** Find contiguous available chairs without disturbing another party. */
function place(plan: Plan, guest: Guest, tableId: string, firstChair = 0): Plan | null {
  const target = plan.tables.find(t => t.id === tableId);
  if (!target) return null;
  const count = size(guest);
  const chairs = target.chairs.map(id => id === guest.id ? null : id);
  let start = -1;
  const available = capacity(target);
  for (let offset = 0; offset < available; offset++) {
    const i = (firstChair + offset) % available;
    if (i + count > available) continue;
    if (chairs.slice(i, i + count).every(id => !id)) { start = i; break; }
  }
  if (start < 0) return null;
  return { ...plan, tables: plan.tables.map(t => ({ ...t, chairs: t.id === tableId
    ? chairs.map((id, i) => i >= start && i < start + count ? guest.id : id)
    : t.chairs.map(id => id === guest.id ? null : id) })),
  snapshot: { ...plan.snapshot, [guest.id]: count } };
}
function unseat(plan: Plan, guestId: string): Plan {
  const snapshot = { ...plan.snapshot };
  delete snapshot[guestId];
  return { ...plan, snapshot, tables: plan.tables.map(t => ({ ...t, chairs: t.chairs.map(id => id === guestId ? null : id) })) };
}
function autoPlace(plan: Plan, guests: Guest[]): Plan {
  let next: Plan = { ...plan, snapshot: {}, tables: plan.tables.map(t => ({ ...t, chairs: t.chairs.map(() => null) })) };
  const byId = new Map(guests.map(g => [g.id, g]));
  const units = guests.filter(g => !g.companionOf || !byId.has(g.companionOf))
    .map(g => [g, ...guests.filter(other => other.companionOf === g.id)]);
  units.sort((a, b) => b.reduce((n, g) => n + size(g), 0) - a.reduce((n, g) => n + size(g), 0));
  for (const unit of units) {
    const total = unit.reduce((n, g) => n + size(g), 0);
    const candidates = [...next.tables].sort((a, b) => used(a) - used(b));
    for (const table of candidates) {
      if (capacity(table) - used(table) < total) continue;
      let attempt: Plan | null = next;
      for (const guest of unit) { attempt = attempt && place(attempt, guest, table.id); }
      if (attempt) { next = attempt; break; }
    }
  }
  return next;
}

function Action({ title, onPress, primary = false, disabled = false, icon }: {
  title: string; onPress: () => void; primary?: boolean; disabled?: boolean; icon?: WorkspaceIconName;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={[s.action, primary && s.primary, disabled && s.disabled]}>
    {icon ? <WorkspaceIcon name={icon} size={19} color={c.ink} /> : <Text style={[s.actionText, primary && s.primaryText]}>{title}</Text>}
  </Pressable>;
}

type MarkerProps = {
  x: number; y: number; w: number; h: number; rotation: number; shape: string; title: string; selected: boolean;
  width: number; height: number; onSelect: () => void; onMove: (x: number, y: number) => void;
  onDragStart: () => void; onDragEnd: () => void;
  table?: Table; guests?: Map<string, Guest>; picked?: string | null;
  onChair?: (index: number, occupant: string | null) => void;
};

/** Drag locally and commit on release so the rest of the floor does not re-render on every frame. */
class Marker extends Component<MarkerProps, { position: { x: number; y: number } | null }> {
  state: { position: { x: number; y: number } | null } = { position: null };
  private start = { x: 0, y: 0 };
  private responder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 5,
    onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 5,
    onPanResponderGrant: () => { this.start = { x: this.props.x, y: this.props.y }; this.props.onDragStart(); },
    onPanResponderMove: (_, g) => {
      this.setState({ position: {
        x: clamp(this.start.x + g.dx / Math.max(1, this.props.width) * 100, 4, 96),
        y: clamp(this.start.y + g.dy / Math.max(1, this.props.height) * 100, 6, 94),
      } });
    },
    onPanResponderRelease: () => {
      if (this.state.position) this.props.onMove(this.state.position.x, this.state.position.y);
      this.props.onDragEnd();
      this.setState({ position: null });
    },
    onPanResponderTerminate: () => { this.props.onDragEnd(); this.setState({ position: null }); },
    onPanResponderTerminationRequest: () => false,
  });
  render() {
  const { w, h, rotation, shape, title, selected, width, height, onSelect, table, guests, picked, onChair } = this.props;
  const { x, y } = this.state.position ?? this.props;
  const boxW = Math.max(38, width * w / 100), boxH = Math.max(32, height * h / 100);
  const margin = table ? 26 : 0;
  return <View {...this.responder.panHandlers} style={{ position: 'absolute', left: width * x / 100 - boxW / 2 - margin,
    top: height * y / 100 - boxH / 2 - margin, width: boxW + margin * 2, height: boxH + margin * 2, transform: [{ rotate: rotation + 'deg' }] }}>
    <Pressable accessibilityRole="button" accessibilityLabel={title + ', select to edit'} accessibilityState={{ selected }}
      onPress={onSelect} style={[s.marker, { position: 'absolute', left: margin, top: margin, width: boxW, height: boxH }, shape === 'round' && s.round, shape === 'soft' && s.soft,
        !table && s.venue, shape === 'long' && s.long, selected && s.selected]}>
      {table ? <>
        <Text numberOfLines={1} style={s.markerName}>{table.name}</Text>
        <Text style={s.markerLoad}>{used(table)} / {table.seats}</Text>
        <Text numberOfLines={2} style={s.markerText}>
          {[...new Set(table.chairs.filter((v): v is string => !!v))].map(id => guests?.get(id)?.name || 'Unknown guest').join(', ') || 'Every chair free'}
        </Text>
      </> : <Text numberOfLines={2} style={s.markerText}>{title}</Text>}
    </Pressable>
    {table?.chairs.map((occupant, index) => {
      const point = chairPoint(table.shape, table.seats, index);
      const guest = occupant ? guests?.get(occupant) : undefined;
      const held = index >= capacity(table);
      const continued = !!occupant && table.chairs[(index - 1 + table.chairs.length) % table.chairs.length] === occupant;
      const who = held ? 'held spare' : guest?.name || (occupant ? 'Unknown guest' : 'empty');
      return <Pressable key={index} accessibilityRole="button" disabled={held} hitSlop={3}
        accessibilityLabel={table.name + ', chair ' + (index + 1) + ', ' + who}
        onPress={() => onChair?.(index, occupant)}
        style={[s.chair, { left: margin + boxW * point.left / 100, top: margin + boxH * point.top / 100 },
          table.shape === 'long' && s.longChair, occupant && s.takenChair, continued && s.continuedChair,
          held && s.spareChair, !occupant && !held && !!picked && s.openChair]}>
        <Text style={[s.chairText, !!occupant && s.takenText]}>{held ? '–' : occupant ? continued ? '·' : guest ? initials(guest.name) : '?' : index + 1}</Text>
      </Pressable>;
    })}
  </View>;
  }
}

export default function SeatingPlan({ id, token, onBack, onExpired }: Props) {
  const [data, setData] = useState<ResponseData | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useState<'list' | 'floor'>('list');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusPanel = useRef(false);
  const panelY = useRef<number | null>(null);
  const dirty = !!plan && !!data && payload(plan) !== payload(data.seating);
  const report = useCallback((problem: unknown) => {
    if (problem instanceof ApiError && problem.status === 401) onExpired();
    else setError(problem instanceof Error ? problem.message : 'Something went wrong.');
  }, [onExpired]);
  const accept = useCallback((result: ResponseData) => {
    setData(result); setPlan(result.seating); setSelected(null); setSaved(false);
  }, []);
  function reload() {
    setLoading(true); setError('');
    void request(id, token).then(accept).catch(report).finally(() => setLoading(false));
  }
  useEffect(() => {
    const controller = new AbortController();
    void request(id, token, undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) accept(result); })
      .catch(problem => { if (!controller.signal.aborted) report(problem); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, token, accept, report]);
  const leave = useCallback(() => {
    if (saving) return;
    if (!dirty) { onBack(); return; }
    Alert.alert('Discard seating changes?', 'Your saved plan will stay unchanged.', [
      { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: onBack },
    ]);
  }, [dirty, saving, onBack]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => listener.remove();
  }, [leave]);
  const guests = useMemo(() => (data?.guests || []).filter(confirmed), [data]);
  const byId = useMemo(() => new Map(guests.map(g => [g.id, g])), [guests]);
  const assigned = useMemo(() => new Set(plan?.tables.flatMap(t => t.chairs.filter((v): v is string => !!v)) || []), [plan]);
  function change(fn: (p: Plan) => Plan) {
    setPlan(p => p ? fn(p) : p); setSaved(false); setError('');
  }
  function updateTable(id: string, patch: Partial<Table>) {
    change(p => ({ ...p, tables: p.tables.map(t => t.id === id ? { ...t, ...patch } : t) }));
  }
  function updateItem(id: string, patch: Partial<Item>) {
    change(p => ({ ...p, items: (p.items || []).map(t => t.id === id ? { ...t, ...patch } : t) }));
  }
  function addTable(shape: Shape) {
    if (!plan) return;
    const index = plan.tables.length;
    const table: Table = { id: uid('table'), name: 'Table ' + (index + 1), shape, seats: 8,
      x: 16 + index % 4 * 22, y: clamp(20 + Math.floor(index / 4) * 22, 6, 94),
      chairs: Array(8).fill(null), rotation: 0, spare: 0 };
    change(p => ({ ...p, tables: [...p.tables, table] }));
    setSelected({ kind: 'table', id: table.id }); setAddOpen(false);
  }
  function addItem(label: string, shape: Item['shape']) {
    const item: Item = { id: uid('venue'), label, shape, x: 50, y: 75, w: 30, h: 10, rotation: 0 };
    change(p => ({ ...p, items: [...(p.items || []), item] }));
    setSelected({ kind: 'item', id: item.id }); setAddOpen(false);
  }
  function assign(guest: Guest, tableId: string) {
    const next = plan && place(plan, guest, tableId);
    if (!next) { setError('This table does not have enough adjacent seats for that party.'); return; }
    change(() => next);
  }
  function tapChair(tableId: string, index: number, occupant: string | null) {
    if (occupant) { confirmUnseat(occupant); return; }
    if (!picked) { setError('Choose an unseated party above, then tap a free chair.'); return; }
    const guest = byId.get(picked);
    const next = guest && plan ? place(plan, guest, tableId, index) : null;
    if (!next) { setError('This table needs more adjacent free chairs for that party.'); return; }
    change(() => next); setPicked(null);
  }
  function confirmUnseat(guestId: string) {
    Alert.alert('Unseat ' + (byId.get(guestId)?.name || 'this party') + '?',
      'The party will return to the unseated list. Save the plan to apply this change.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Unseat', style: 'destructive', onPress: () => change(p => unseat(p, guestId)) },
      ]);
  }
  function selectFromList(selection: Selection) {
    focusPanel.current = true;
    setSelected(selection);
    if (selected?.id === selection?.id && panelY.current !== null) {
      focusPanel.current = false;
      scroll.current?.scrollTo({ y: panelY.current, animated: true });
    }
  }
  useEffect(() => {
    if (!focusPanel.current || !selected) return;
    const frame = requestAnimationFrame(() => {
      if (focusPanel.current && panelY.current !== null) {
        focusPanel.current = false;
        scroll.current?.scrollTo({ y: panelY.current, animated: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selected]);
  function removeSelection() {
    if (!selected) return;
    Alert.alert('Remove ' + (selected.kind === 'table' ? 'table' : 'venue item') + '?',
      selected.kind === 'table' ? 'Guests at this table will become unseated.' : 'This item will be removed from the floor.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => {
        change(p => {
          if (selected.kind === 'item') return { ...p, items: (p.items || []).filter(i => i.id !== selected.id) };
          const removed = p.tables.find(t => t.id === selected.id)?.chairs.filter((v): v is string => !!v) || [];
          const next = removed.reduce((acc, guestId) => unseat(acc, guestId), p);
          return { ...next, tables: next.tables.filter(t => t.id !== selected.id) };
        }); setSelected(null);
      } }]);
  }
  async function save() {
    if (!plan || !data || saving || !dirty) return;
    setSaving(true); setError('');
    try {
      const result = await request(id, token, { seating: plan, expectedUpdatedAt: data.seating.updatedAt ?? null });
      setData(result); setPlan(result.seating); setSaved(true);
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 409) {
        setError('This plan changed elsewhere. Reload to see the latest version.');
        Alert.alert('Plan changed elsewhere', 'Reloading discards your unsaved changes.', [
          { text: 'Keep editing', style: 'cancel' }, { text: 'Reload', style: 'destructive', onPress: reload },
        ]);
      } else report(problem);
    } finally { setSaving(false); }
  }
  const table = selected?.kind === 'table' ? plan?.tables.find(t => t.id === selected.id) : undefined;
  const item = selected?.kind === 'item' ? plan?.items?.find(t => t.id === selected.id) : undefined;
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <FloatingBackFrame label="Invitation" onBack={leave}>{onScroll => (
    <ScrollView onScroll={onScroll} scrollEventThrottle={16} ref={scroll} contentContainerStyle={[s.content, floatingBackSpacing]} keyboardShouldPersistTaps="handled" scrollEnabled={!dragging}>
            <Text accessibilityRole="header" style={s.title}>Seating plan</Text>
      {loading && !data && <ContentSkeleton kind="floor" label="Loading seating plan" />}
      {!!error && <InlineFeedback tone="error">{error}</InlineFeedback>}
      {!loading && !data && <Action title="Try again" onPress={reload} />}
      {data && !data.allowed && <View style={s.panel}><Text style={s.heading}>Letter and Suite</Text>
        <Text style={s.muted}>Seating plans are available on these plans.</Text></View>}
      {data?.allowed && plan && !loading && <>
        <Text style={s.eyebrow}>SEATING</Text>
        <Text accessibilityRole="header" style={s.roomTitle}>The room</Text>
        <Text style={s.muted}>{plan.tables.length} tables · {plan.tables.reduce((n, t) => n + t.seats, 0)} chairs · {assigned.size} of {guests.length} parties seated</Text>
        <View style={s.row} accessibilityRole="tablist">
          {(['list', 'floor'] as const).map(mode => <Pressable key={mode} accessibilityRole="tab"
            accessibilityState={{ selected: view === mode }} onPress={() => { setView(mode); setPicked(null); setError(''); }}
            style={[s.chip, view === mode && s.chipPicked]}>
            <Text style={[s.chipText, view === mode && s.pickedText]}>{mode === 'list' ? 'Table list' : 'Floor map'}</Text>
          </Pressable>)}
        </View>
        <Text style={s.muted}>{view === 'list'
          ? 'Select a table to edit it or seat confirmed parties.'
          : 'Swipe across the room. Drag tables to move them, or choose a party and tap a free chair.'}</Text>
        <View style={s.tray}>
          <Text style={s.label}>Unseated parties · {guests.filter(g => !assigned.has(g.id)).length}</Text>
          {picked && <View style={s.lineRow}><Text style={s.flexText}>Seating {byId.get(picked)?.name}</Text>
            <Action title="Cancel" onPress={() => setPicked(null)} /></View>}
          {view === 'floor' && guests.some(g => !assigned.has(g.id)) ? <ScrollView horizontal showsHorizontalScrollIndicator={false}
            contentContainerStyle={s.trayRow} keyboardShouldPersistTaps="handled">
            {guests.filter(g => !assigned.has(g.id)).map(g => <Pressable key={g.id} accessibilityRole="button"
              accessibilityState={{ selected: picked === g.id }} onPress={() => setPicked(picked === g.id ? null : g.id)}
              style={[s.chip, picked === g.id && s.chipPicked]}>
              <Text style={[s.chipText, picked === g.id && s.pickedText]}>{g.name} · {size(g)}</Text>
            </Pressable>)}
          </ScrollView> : guests.every(g => assigned.has(g.id)) ? <Text style={s.muted}>All confirmed parties are seated.</Text>
            : <Text style={s.muted}>Select a table to assign a party.</Text>}
        </View>
        {view === 'list' && (plan.tables.length > 0 || !!plan.items?.length) ? <View style={s.panel}>
          <Text accessibilityRole="header" style={s.heading}>Tables & venue features</Text>
          {plan.tables.map(t => <Pressable key={t.id} accessibilityRole="button"
            accessibilityState={{ selected: table?.id === t.id }} onPress={() => selectFromList({ kind: 'table', id: t.id })}
            style={s.listRow}>
            <View style={s.flexText}><Text style={s.label}>{t.name}</Text>
              <Text style={s.muted}>{used(t)} of {capacity(t)} seats filled · {t.shape}</Text></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={s.link}>Edit</Text>
              <DirectionalChevron direction="right" color={theme.colors.accentText} /></View>
          </Pressable>)}
          {(plan.items || []).map(i => <Pressable key={i.id} accessibilityRole="button"
            accessibilityState={{ selected: item?.id === i.id }} onPress={() => selectFromList({ kind: 'item', id: i.id })}
            style={s.listRow}><Text style={s.flexText}>{i.label}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={s.link}>Edit</Text>
              <DirectionalChevron direction="right" color={theme.colors.accentText} /></View></Pressable>)}
        </View> : null}
        {!plan.tables.length && !plan.items?.length ? <View style={s.panel}>
          <Text style={s.muted}>Add a table to start your floor plan.</Text>
        </View> : view === 'floor' ? <ScrollView horizontal nestedScrollEnabled scrollEnabled={!dragging} style={s.floorScroll}
          keyboardShouldPersistTaps="handled">
        <View style={s.floor}>
          <Svg width={FLOOR_WIDTH} height={FLOOR_HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs><Pattern id="floorDots" x="0" y="0" width="22" height="22" patternUnits="userSpaceOnUse">
              <Circle cx="1" cy="1" r=".8" fill="#786446" fillOpacity=".18" />
            </Pattern></Defs><Rect width={FLOOR_WIDTH} height={FLOOR_HEIGHT} fill="url(#floorDots)" />
          </Svg>
          {plan.tables.map(t => <Marker key={t.id} x={t.x} y={t.y}
            w={(t.shape === 'long' ? 156 : 122) / FLOOR_WIDTH * 100} h={(t.shape === 'long' ? 92 : 122) / FLOOR_HEIGHT * 100} rotation={t.rotation || 0}
            shape={t.shape} title={t.name} table={t} guests={byId} picked={picked} selected={table?.id === t.id}
            onChair={(index, occupant) => tapChair(t.id, index, occupant)}
            width={FLOOR_WIDTH} height={FLOOR_HEIGHT} onSelect={() => setSelected({ kind: 'table', id: t.id })}
            onDragStart={() => setDragging(true)} onDragEnd={() => setDragging(false)}
            onMove={(x, y) => updateTable(t.id, { x, y })} />)}
          {(plan.items || []).map(i => <Marker key={i.id} x={i.x} y={i.y} w={i.w} h={i.h}
            rotation={i.rotation} shape={i.shape} title={i.label} selected={item?.id === i.id}
            width={FLOOR_WIDTH} height={FLOOR_HEIGHT} onSelect={() => setSelected({ kind: 'item', id: i.id })}
            onDragStart={() => setDragging(true)} onDragEnd={() => setDragging(false)}
            onMove={(x, y) => updateItem(i.id, { x, y })} />)}
        </View>
        </ScrollView> : null}
        <View style={s.row}><Action title={addOpen ? 'Close add menu' : 'Add to floor'} onPress={() => setAddOpen(!addOpen)} primary />
          <Action title="Auto seat" disabled={!plan.tables.length || !guests.length} onPress={() =>
            Alert.alert('Auto seat confirmed guests?', 'This replaces current table assignments with balanced seating.', [
              { text: 'Cancel', style: 'cancel' }, { text: 'Auto seat', onPress: () => change(p => autoPlace(p, guests)) },
            ])} /></View>
        {addOpen && <View style={s.panel}>
          <Text style={s.heading}>Table shape</Text><View style={s.row}>
            {(['round', 'long', 'square'] as const).map(shape => <Action key={shape} title={shape[0].toUpperCase() + shape.slice(1)} onPress={() => addTable(shape)} />)}
          </View>
          <Text style={s.heading}>Venue feature</Text><View style={s.row}>
            {([['Stage', 'rect'], ['Dance floor', 'rect'], ['Bar', 'soft'], ['Buffet', 'soft'], ['Entrance', 'round'], ['Area', 'rect']] as const)
              .map(([label, shape]) => <Action key={label} title={label} onPress={() => addItem(label, shape)} />)}
          </View>
        </View>}
        {table && <View style={s.panel} onLayout={event => {
          panelY.current = event.nativeEvent.layout.y;
          if (focusPanel.current) { focusPanel.current = false; scroll.current?.scrollTo({ y: panelY.current, animated: true }); }
        }}>
          <Text style={s.heading}>Edit table</Text>
          <Text style={s.label}>Table name</Text><TextInput selectionColor="#b08d57" cursorColor="#7a5c32" style={s.input} value={table.name} maxLength={60}
            onChangeText={name => updateTable(table.id, { name })} />
          <Text style={s.label}>Shape</Text><View style={s.row}>
            {(['round', 'long', 'square'] as const).map(shape => <Action key={shape}
              title={(table.shape === shape ? '✓ ' : '') + shape} onPress={() => updateTable(table.id, { shape })} />)}
          </View>
          <Text style={s.label}>Seats · {table.seats}</Text><View style={s.row}>
            <Action title="−" disabled={table.seats <= 2} onPress={() => {
              const count = table.seats - 1;
              if (table.chairs[count]) { setError('Unseat the party using the last chair before reducing the seat count.'); return; }
              updateTable(table.id, { seats: count, chairs: table.chairs.slice(0, count), spare: Math.min(table.spare || 0, count - 1) });
            }} />
            <Action title="+" disabled={table.seats >= 20} onPress={() => updateTable(table.id, {
              seats: table.seats + 1, chairs: [...table.chairs, null] })} />
          </View>
          <Text style={s.label}>Reserved spare chairs · {table.spare || 0}</Text><View style={s.row}>
            <Action title="− spare" disabled={!table.spare} onPress={() => updateTable(table.id, { spare: (table.spare || 0) - 1 })} />
            <Action title="+ spare" disabled={(table.spare || 0) >= Math.min(2, table.seats - 1) ||
              !!table.chairs[table.seats - 1 - (table.spare || 0)]}
              onPress={() => updateTable(table.id, { spare: (table.spare || 0) + 1 })} />
          </View>
          <Position x={table.x} y={table.y} rotation={table.rotation || 0}
            onChange={patch => updateTable(table.id, patch)} />
          <Text style={s.heading}>Guests at this table</Text>
          {[...new Set(table.chairs.filter((v): v is string => !!v))].map(gid => <View key={gid} style={s.lineRow}>
            <Text style={s.flexText}>{byId.get(gid)?.name || 'Unknown guest'}</Text>
            <Action title="Unseat" onPress={() => confirmUnseat(gid)} />
          </View>)}
          <Text style={s.label}>Seat a confirmed party</Text>
          {guests.filter(g => !assigned.has(g.id)).map(g => <View key={g.id} style={s.lineRow}>
            <Text style={s.flexText}>{g.name} · {size(g)} seats</Text>
            <Action title="Seat" disabled={size(g) > capacity(table) - used(table)} onPress={() => assign(g, table.id)} />
          </View>)}
          {guests.every(g => assigned.has(g.id)) && <Text style={s.muted}>All confirmed parties are seated.</Text>}
          <Action title="Remove table" onPress={removeSelection} />
        </View>}
        {item && <View style={s.panel} onLayout={event => {
          panelY.current = event.nativeEvent.layout.y;
          if (focusPanel.current) { focusPanel.current = false; scroll.current?.scrollTo({ y: panelY.current, animated: true }); }
        }}><Text style={s.heading}>Edit venue feature</Text>
          <Text style={s.label}>Name</Text><TextInput selectionColor="#b08d57" cursorColor="#7a5c32" style={s.input} value={item.label} maxLength={40}
            onChangeText={label => updateItem(item.id, { label })} />
          <Text style={s.label}>Size</Text><View style={s.row}>
            <Action title="Narrower" onPress={() => updateItem(item.id, { w: clamp(item.w - 4, 6, 96) })} />
            <Action title="Wider" onPress={() => updateItem(item.id, { w: clamp(item.w + 4, 6, 96) })} />
            <Action title="Shorter" onPress={() => updateItem(item.id, { h: clamp(item.h - 4, 4, 60) })} />
            <Action title="Taller" onPress={() => updateItem(item.id, { h: clamp(item.h + 4, 4, 60) })} />
          </View>
          <Position x={item.x} y={item.y} rotation={item.rotation} onChange={patch => updateItem(item.id, patch)} />
          <Action title="Remove feature" onPress={removeSelection} />
        </View>}
        <View style={s.panel}><Text style={s.heading}>{plan.finalized ? 'Seating is final' : 'Hidden from guests'}</Text>
          <Text style={s.muted}>{plan.finalized ? 'Guests can see their assigned table after you save.' :
            'Guests see their table only after you mark the plan final and save.'}</Text>
          <Action title={plan.finalized ? 'Stop showing seating' : 'Mark seating final'} disabled={!plan.tables.length}
            onPress={() => change(p => ({ ...p, finalized: !p.finalized }))} />
        </View>
      </>}
    </ScrollView>
    )}</FloatingBackFrame>
    {data?.allowed && (dirty || saved || saving) && <View style={s.footer}>
      {saved && <InlineFeedback tone="success">Seating plan saved.</InlineFeedback>}
      {dirty && <Action title={saving ? 'Saving…' : 'Save seating plan'} primary disabled={saving} onPress={() => void save()} />}
    </View>}
  </KeyboardAvoidingView>;
}

function Position({ x, y, rotation, onChange }: {
  x: number; y: number; rotation: number; onChange: (patch: { x?: number; y?: number; rotation?: number }) => void;
}) {
  return <><Text style={s.label}>Position and rotation</Text><View style={s.row}>
    <Action title="Move left" icon="back" onPress={() => onChange({ x: clamp(x - 4, 4, 96) })} />
    <Action title="Move right" icon="forward" onPress={() => onChange({ x: clamp(x + 4, 4, 96) })} />
    <Action title="Move up" icon="up" onPress={() => onChange({ y: clamp(y - 4, 6, 94) })} />
    <Action title="Move down" icon="down" onPress={() => onChange({ y: clamp(y + 4, 6, 94) })} />
    <Action title="Rotate" onPress={() => onChange({ rotation: (rotation + 15) % 360 })} />
  </View></>;
}

const s = StyleSheet.create({
  root: { flex: 1 }, content: { padding: 20, paddingBottom: 40, gap: 14 },
  back: { alignSelf: 'flex-start', minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontFamily: theme.fonts.display, color: c.ink, fontSize: 31, lineHeight: 36 },
  heading: { fontFamily: theme.fonts.ui, color: c.ink, fontSize: 19, fontWeight: '600', flexShrink: 1 },
  muted: { fontFamily: theme.fonts.ui, color: c.muted, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: theme.fonts.ui, color: c.ink, fontSize: 15, fontWeight: '600' },
  link: { fontFamily: theme.fonts.ui, color: c.accentText, fontSize: 16, fontWeight: '600' },
  error: { color: c.danger, fontSize: 15 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 48, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: c.lineStrong,
    justifyContent: 'center', alignItems: 'center' },
  primary: { backgroundColor: c.ink, borderColor: c.ink }, disabled: { opacity: .45 },
  actionText: { fontFamily: theme.fonts.ui, fontSize: 15, color: c.ink, fontWeight: '600' }, primaryText: { color: c.surface },
  panel: { padding: 16, gap: 12, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 16 },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.lineStrong, paddingHorizontal: 12,
    color: c.ink, fontFamily: theme.fonts.ui, fontSize: 16 },
  eyebrow: { color: c.accentText, fontFamily: theme.fonts.ui, fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  roomTitle: { color: c.ink, fontFamily: theme.fonts.display, fontSize: 28 },
  tray: { gap: 8, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.line },
  trayRow: { gap: 8, alignItems: 'center', paddingVertical: 4 },
  chip: { borderWidth: 1, borderColor: c.lineStrong, borderRadius: 22, paddingHorizontal: 13, minHeight: 48, justifyContent: 'center' },
  chipPicked: { backgroundColor: c.ink, borderColor: c.ink },
  chipText: { color: c.ink, fontFamily: theme.fonts.ui, fontSize: 14 },
  pickedText: { color: c.surface },
  floorScroll: { borderWidth: 1, borderColor: c.lineStrong, borderRadius: 14, flexGrow: 0 },
  floor: { width: FLOOR_WIDTH, height: FLOOR_HEIGHT, backgroundColor: '#fbf8f2', overflow: 'hidden' },
  marker: { borderRadius: 5, borderWidth: 1, borderColor: '#a48c68', backgroundColor: '#f2e7d5',
    justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, gap: 2 },
  round: { borderRadius: 99 }, long: { borderRadius: 40 }, soft: { borderRadius: 12 },
  venue: { backgroundColor: '#e0e8dc', borderColor: '#789172', borderStyle: 'dashed' },
  selected: { borderWidth: 2, borderColor: c.ink, backgroundColor: '#eadcc5' },
  markerName: { color: c.ink, fontFamily: theme.fonts.ui, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  markerLoad: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 11 },
  markerText: { color: c.ink, fontSize: 10, fontWeight: '600', textAlign: 'center' },
  chair: { position: 'absolute', width: 26, height: 26, borderRadius: 13, borderWidth: 1,
    borderColor: '#ab9779', backgroundColor: '#fffdf8', justifyContent: 'center', alignItems: 'center',
    transform: [{ translateX: -13 }, { translateY: -13 }] },
  longChair: { borderRadius: 8 },
  takenChair: { backgroundColor: '#536b55', borderColor: '#405342' },
  continuedChair: { backgroundColor: '#748773' },
  spareChair: { backgroundColor: '#e4dfd5', borderStyle: 'dashed' },
  openChair: { borderColor: '#45664c', borderWidth: 2 },
  chairText: { color: c.muted, fontFamily: theme.fonts.ui, fontSize: 9, fontWeight: '600' },
  takenText: { color: '#fff' },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  listRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, paddingVertical: 6 },
  flexText: { flex: 1, color: c.ink, fontFamily: theme.fonts.ui, fontSize: 15 },
  footer: { padding: 16, gap: 6, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.surface },
});
