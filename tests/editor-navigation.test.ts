import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Editor from '@/components/Editor';
import AppCardEditor from '@/components/app/AppCardEditor';
import AppInvitationPage from '@/app/app/i/[id]/page';
import AppGuestPage from '@/app/app/i/[id]/guest/page';
import { buildInvitation } from '@/lib/defaults';

const stubs = vi.hoisted(() => ({
  push: vi.fn(),
  getInvitation: vi.fn(),
  effects: [] as (() => void | (() => void))[],
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: stubs.push }) }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'host' }) }));
vi.mock('@/lib/store', () => ({ getInvitation: stubs.getInvitation, ownerPlan: async () => 'note' }));
vi.mock('@/components/GuestView', () => ({ default: () => null }));
vi.mock('@/components/app/PlanUpgrade', () => ({ default: () => null }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useCallback: (fn: unknown) => fn,
  useEffect: (effect: () => void | (() => void)) => stubs.effects.push(effect),
  useId: () => 'editor',
  useMemo: (make: () => unknown) => make(),
  useRef: (current: unknown) => ({ current }),
  useState: (value: unknown) => [typeof value === 'function' ? value() : value, () => {}],
}));

type Props = {
  children?: ReactNode;
  onClick?: () => void;
  onChange?: (event: { target: { value: string } }) => void;
  onNavigate?: (event: { preventDefault: () => void }) => void;
  'aria-label'?: string;
  href?: string;
};
function find(node: ReactNode, match: (node: ReactElement<Props>) => boolean): ReactElement<Props> | undefined {
  if (!isValidElement<Props>(node)) return;
  if (match(node)) return node;
  return Children.toArray(node.props.children).map((child) => find(child, match)).find(Boolean);
}

const assign = vi.fn();
const reload = vi.fn();
let browser: EventTarget;
let invitation: ReturnType<typeof buildInvitation>;
let cleanup: (() => void)[];

beforeEach(() => {
  vi.clearAllMocks();
  browser = new EventTarget();
  invitation = { ...buildInvitation(), ownerId: 'host' };
  stubs.getInvitation.mockResolvedValue(invitation);
  stubs.effects.length = 0;
  cleanup = [];
  vi.stubGlobal('window', Object.assign(browser, { location: { assign, reload } }));
  vi.useFakeTimers();
});

afterEach(() => {
  for (const dispose of cleanup.reverse()) dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mount(EditorComponent: typeof Editor | typeof AppCardEditor) {
  const view = EditorComponent({ initial: invitation, plan: 'note' });
  cleanup = stubs.effects.flatMap((effect) => effect() ?? []);
  return view;
}

it('waits for the latest save before opening a fresh Preview document', async () => {
  const view = mount(Editor);
  let acknowledge!: (response: Response) => void;
  const put = vi.fn(() => new Promise<Response>((resolve) => { acknowledge = resolve; }));
  vi.stubGlobal('fetch', put);
  const title = find(view, (el) => el.props['aria-label'] === 'Invitation title');
  title!.props.onChange!({ target: { value: 'Saved before Preview' } });
  const preview = find(view, (el) => el.type === 'button' && el.props.children === 'Preview');
  preview!.props.onClick!();
  expect(put).toHaveBeenCalledOnce();
  expect(assign).not.toHaveBeenCalled();
  acknowledge(Response.json({}));
  await vi.advanceTimersByTimeAsync(0);
  expect(assign).toHaveBeenCalledWith(`/app/i/${invitation.id}/guest?from=editor`);
  expect(stubs.push).not.toHaveBeenCalled();
});

it('opens the explicit full editor in a fresh document when leaving the simple editor', async () => {
  const view = mount(AppCardEditor);
  const href = `/create?id=${encodeURIComponent(invitation.id)}`;
  const full = find(view, (el) => el.props.href === href);
  full!.props.onNavigate!({ preventDefault: vi.fn() });
  await vi.advanceTimersByTimeAsync(0);
  expect(assign).toHaveBeenCalledWith(href);
  expect(stubs.push).not.toHaveBeenCalled();
});

it.each([['full', Editor], ['simple', AppCardEditor]] as const)('reloads a restored %s editor instead of reopening an old saved snapshot', (_mode, EditorComponent) => {
  mount(EditorComponent);
  browser.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false }));
  expect(reload).not.toHaveBeenCalled();
  browser.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  expect(reload).toHaveBeenCalledOnce();
});

it('guards browser Back immediately after an edit and stops warning after save', async () => {
  const view = mount(Editor);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({})));
  const triesToLeave = () => !browser.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  expect(triesToLeave()).toBe(false);
  find(view, (el) => el.props['aria-label'] === 'Invitation title')!.props.onChange!({ target: { value: 'Unsaved title' } });
  expect(triesToLeave()).toBe(true);
  await vi.advanceTimersByTimeAsync(650);
  expect(triesToLeave()).toBe(false);
});

it.each([['full', Editor], ['simple', AppCardEditor]] as const)('opens the overview guide after Done in the %s editor', async (_mode, EditorComponent) => {
  const view = mount(EditorComponent);
  find(view, (el) => el.type === 'button' && el.props.children === 'Done')!.props.onClick!();
  await vi.advanceTimersByTimeAsync(0);
  expect(assign).toHaveBeenCalledWith(`/app/i/${invitation.id}?guide=open`);
});

it('makes overview → editor a real history boundary so Back can invoke beforeunload', async () => {
  const view = await AppInvitationPage({ params: Promise.resolve({ id: invitation.id }), searchParams: Promise.resolve({}) });
  const edit = find(view, (el) => el.props.href === `/app/i/${invitation.id}/edit`);
  expect(edit?.type).toBe('a');
});

it.each(['editor', 'full-editor'])('makes Preview → Back to editor use a fresh document (%s)', async (from) => {
  const view = await AppGuestPage({ params: Promise.resolve({ id: invitation.id }), searchParams: Promise.resolve({ from }) });
  const back = find(view, (el) => el.props.children === 'Back to editor');
  expect(back?.props.href).toBe(from === 'editor' ? `/app/i/${invitation.id}/edit` : `/create?id=${invitation.id}`);
  expect(back?.type).toBe('a');
});
