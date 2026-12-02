import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import StartInvitation from '@/components/app/StartInvitation';
import SignOutButton from '@/components/SignOutButton';
import RefreshDraftList from '@/components/app/RefreshDraftList';
import { NEW_DRAFT_KEY } from '@/lib/workspace-draft';

const hooks = vi.hoisted(() => ({ index: 0, state: [] as unknown[], push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), effects: [] as (() => () => void)[] }));
vi.mock('next/navigation', () => ({ useRouter: () => hooks }));
vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  useEffect: (fn: () => () => void) => hooks.effects.push(fn),
  useState: (initial: unknown) => {
    const i = hooks.index++;
    if (!(i in hooks.state)) hooks.state[i] = initial;
    return [hooks.state[i], (next: unknown) => { hooks.state[i] = next; }];
  },
}));

type Props = { children?: ReactNode; disabled?: boolean; onClick?: () => Promise<void> | void; role?: string };
function find(node: ReactNode, match: (node: ReactElement<Props>) => boolean): ReactElement<Props> | undefined {
  if (!isValidElement<Props>(node)) return;
  if (match(node)) return node;
  return Children.toArray(node.props.children).map((child) => find(child, match)).find(Boolean);
}

const location = { assign: vi.fn(), replace: vi.fn() };
const request = vi.fn<typeof fetch>();
const session = new Map<string, string>();
let browser: EventTarget;

beforeEach(() => {
  vi.clearAllMocks();
  request.mockReset();
  hooks.state.length = 0;
  hooks.effects.length = 0;
  session.clear();
  browser = new EventTarget();
  const sessionStorage = { setItem: session.set.bind(session), getItem: session.get.bind(session), removeItem: session.delete.bind(session) };
  vi.stubGlobal('window', Object.assign(browser, { location, sessionStorage }));
  vi.stubGlobal('fetch', request);
});

afterEach(() => vi.unstubAllGlobals());

function render(component: () => ReactElement) {
  hooks.index = 0;
  const view = component();
  const button = find(view, (node) => node.type === 'button')!;
  return { button, alert: find(view, (node) => node.props.role === 'alert') };
}

const start = () => StartInvitation({ children: 'Start blank' });
const signout = () => SignOutButton({ next: '/app' });

it('starts a fresh document after creating a draft so the dashboard cannot reuse the empty workspace cache', async () => {
  let finish!: (response: Response) => void;
  request.mockImplementationOnce(() => new Promise<Response>((resolve) => { finish = resolve; }));
  render(start).button.props.onClick!();
  expect(location.assign).not.toHaveBeenCalled();
  expect(render(start).button.props.disabled).toBe(true);
  finish(Response.json({ invitation: { id: 'new-draft' } }, { status: 201 }));
  await vi.waitFor(() => expect(location.assign).toHaveBeenCalledWith('/app/i/new-draft/edit'));
  expect(hooks.push).not.toHaveBeenCalled();
  expect(session.get(NEW_DRAFT_KEY)).toBe('new-draft');
});

it('refreshes a stale dashboard from the server on browser restoration without reloading its document', () => {
  RefreshDraftList({ ids: [] });
  const stop = hooks.effects[0]();
  try {
    expect(hooks.refresh).not.toHaveBeenCalled();
    session.set(NEW_DRAFT_KEY, 'new-draft');
    browser.dispatchEvent(new Event('pageshow'));
    browser.dispatchEvent(new Event('pageshow'));
    expect(hooks.refresh).toHaveBeenCalledOnce();
    expect(session.has(NEW_DRAFT_KEY)).toBe(false);
  } finally {
    stop();
  }
});

it('does not refresh a dashboard that already received the created draft', () => {
  session.set(NEW_DRAFT_KEY, 'new-draft');
  RefreshDraftList({ ids: ['new-draft'] });
  const stop = hooks.effects[0]();
  try {
    expect(hooks.refresh).not.toHaveBeenCalled();
    expect(session.has(NEW_DRAFT_KEY)).toBe(false);
  } finally {
    stop();
  }
});

it('keeps draft creation retryable when the request fails', async () => {
  request.mockResolvedValueOnce(Response.json({ error: 'Quota reached.' }, { status: 403 }));
  render(start).button.props.onClick!();
  await vi.waitFor(() => expect(render(start).alert?.props.children).toBe('Quota reached.'));
  expect(location.assign).not.toHaveBeenCalled();
  expect(render(start).button.props.disabled).toBe(false);
});

it.each(['HTTP 503', 'network failure'] as const)('keeps Account open with a retryable alert after sign-out %s', async (failure) => {
  if (failure === 'HTTP 503') request.mockResolvedValueOnce(Response.json({ error: 'Unavailable' }, { status: 503 }));
  else request.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await render(signout).button.props.onClick!();
  expect(hooks.replace).not.toHaveBeenCalled();
  expect(hooks.refresh).not.toHaveBeenCalled();
  expect(location.replace).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(render(signout).alert?.props.children).toMatch(/sign out.*try again/i));
  expect(render(signout).button.props.disabled).toBe(false);

  request.mockResolvedValueOnce(Response.json({ ok: true }));
  await render(signout).button.props.onClick!();
  await vi.waitFor(() => expect(location.replace).toHaveBeenCalledOnce());
  expect(location.replace).toHaveBeenCalledWith('/app');
});

it('blocks duplicate sign-out requests and leaves only after confirmation', async () => {
  let finish!: (response: Response) => void;
  request.mockImplementation(() => new Promise<Response>((resolve) => { finish = resolve; }));
  render(signout).button.props.onClick!();
  const pending = render(signout).button;
  expect(pending.props.disabled).toBe(true);
  await pending.props.onClick!();
  expect(location.replace).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledOnce();
  finish(Response.json({ ok: true }));
  await vi.waitFor(() => expect(location.replace).toHaveBeenCalledWith('/app'));
});
