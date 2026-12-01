import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEditorSaveQueue, type EditorSaveStatus } from '@/lib/editor-save';

const delay = 700;

function deferred() {
  let resolve!: (success: boolean) => void;
  const result = new Promise<boolean>((done) => { resolve = done; });
  return { result, resolve };
}

function setup() {
  const calls: { snapshot: string; response: ReturnType<typeof deferred> }[] = [];
  let status: EditorSaveStatus = 'saved';
  const queue = createEditorSaveQueue('initial', delay, (snapshot) => {
    const response = deferred();
    calls.push({ snapshot, response });
    return response.result;
  }, (next) => { status = next; });
  return { calls, queue, get status() { return status; } };
}

describe('editor save queue', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('does not save an untouched document', async () => {
    const { queue, calls } = setup();
    await vi.advanceTimersByTimeAsync(delay);
    expect(await queue.flush()).toBe(true);
    expect(calls).toEqual([]);
  });

  it('does not report success before the newest edit is acknowledged', async () => {
    const fixture = setup();
    const { queue, calls } = fixture;
    queue.edit('first');
    await vi.advanceTimersByTimeAsync(delay);
    queue.edit('middle');
    queue.edit('newest');
    const completion = queue.flush();
    expect(queue.flush()).toBe(completion);
    await vi.advanceTimersByTimeAsync(delay);
    expect(calls.map(({ snapshot }) => snapshot)).toEqual(['first']);
    calls[0].response.resolve(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.map(({ snapshot }) => snapshot)).toEqual(['first', 'newest']);
    expect(fixture.status).toBe('saving');
    calls[1].response.resolve(true);
    expect(await completion).toBe(true);
    expect(fixture.status).toBe('saved');
  });

  it('keeps the newest edits after a failed save so Retry can persist them', async () => {
    const fixture = setup();
    const { queue, calls } = fixture;
    queue.edit('first');
    const pending = queue.flush();
    queue.edit('latest');
    calls[0].response.resolve(false);
    expect(await pending).toBe(false);
    expect(fixture.status).toBe('failed');
    expect(queue.isDirty()).toBe(true);
    await vi.advanceTimersByTimeAsync(delay);
    expect(calls).toHaveLength(1);
    const retry = queue.flush();
    expect(calls[1].snapshot).toBe('latest');
    calls[1].response.resolve(true);
    expect(await retry).toBe(true);
    expect(queue.isDirty()).toBe(false);
  });

  it('persists a revert if an in-flight write overwrote the initial value', async () => {
    const { queue, calls } = setup();
    queue.edit('different');
    const writing = queue.flush();
    queue.edit('initial');
    calls[0].response.resolve(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(calls[1].snapshot).toBe('initial');
    calls[1].response.resolve(true);
    expect(await writing).toBe(true);
  });
});
