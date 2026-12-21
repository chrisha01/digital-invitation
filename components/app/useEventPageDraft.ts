'use client';

import { ensureContentRules } from '@/lib/client-content-rules';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { parseEventPage, type EventPageConfig, type EventPageState } from '@/lib/event-page';

type Action = 'save' | 'publish' | 'unpublish';
type AutoSaveStatus = 'saved' | 'pending' | 'saving' | 'incomplete' | 'error' | 'conflict';
type History = { past: EventPageConfig[]; present: EventPageConfig; future: EventPageConfig[] };
const HISTORY_LIMIT = 100;
const AUTOSAVE_DELAY = 1000;
const same = (a: EventPageConfig, b: EventPageConfig) => JSON.stringify(a) === JSON.stringify(b);

/** Serializes writes and keeps the live editor history independent of server normalization. */
export function useEventPageDraft(id: string, initial: EventPageState) {
  const [page, setPage] = useState(initial);
  const pageRef = useRef(initial);
  const [history, setHistory] = useState<History>({ past: [], present: initial.draft, future: [] });
  const draft = history.present;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [savedDraft, setSavedDraft] = useState(initial.draft);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [failure, setFailure] = useState<'error' | 'conflict' | null>(null);
  const failureRef = useRef<'error' | 'conflict' | null>(null);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const dirty = !same(draft, savedDraft);
  const valid = Boolean(parseEventPage(draft, { allowIncomplete: true }));

  const setDraft: Dispatch<SetStateAction<EventPageConfig>> = useCallback(update => {
    setHistory(current => {
      const next = typeof update === 'function' ? update(current.present) : update;
      if (same(next, current.present)) return current;
      return { past: [...current.past, current.present].slice(-HISTORY_LIMIT), present: next, future: [] };
    });
  }, []);
  const undo = useCallback(() => setHistory(current => {
    const previous = current.past.at(-1);
    return previous ? { past: current.past.slice(0, -1), present: previous, future: [current.present, ...current.future] } : current;
  }), []);
  const redo = useCallback(() => setHistory(current => {
    const next = current.future[0];
    return next ? { past: [...current.past, current.present].slice(-HISTORY_LIMIT), present: next, future: current.future.slice(1) } : current;
  }), []);

  const save = useCallback(async (action: Action): Promise<boolean> => {
    // A manual action may arrive during an autosave. Wait for its version first.
    while (inFlight.current) await inFlight.current;
    if (failureRef.current === 'conflict') return false;
    const submitted = draftRef.current;
    if (action !== 'unpublish' && !parseEventPage(submitted, { allowIncomplete: action === 'save' })) {
      setError(action === 'publish'
        ? 'Complete the page title and any schedule, FAQ or link entries before publishing.'
        : 'Some draft settings could not be saved. Check your entries.');
      return false;
    }
    if (action === 'publish') {
      try { if (!await ensureContentRules(id)) return false; }
      catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not load content rules.'); return false; }
    }
    setBusy(true);
    setError(''); setMessage('');
    const request = (async () => {
      try {
        const response = await fetch(`/api/invitations/${encodeURIComponent(id)}/event-page`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, config: submitted, version: pageRef.current.version }),
        });
        const result = await response.json().catch(() => null) as { page?: EventPageState; error?: string } | null;
        if (!response.ok || !result?.page) {
          const conflict = response.status === 409 && /changed|reload|conflict/i.test(result?.error ?? '');
          failureRef.current = conflict ? 'conflict' : 'error';
          setFailure(failureRef.current);
          setError(result?.error || 'Could not save the page.');
          return false;
        }
        pageRef.current = result.page;
        setPage(result.page);
        if (action !== 'unpublish') setSavedDraft(submitted);
        failureRef.current = null;
        setFailure(null);
        if (action !== 'save') setMessage(action === 'publish' ? 'Event Page published.' : 'Event Page unpublished.');
        return true;
      } catch {
        failureRef.current = 'error'; setFailure('error');
        setError('Could not save the page. Check your connection and try again.');
        return false;
      } finally { setBusy(false); }
    })();
    inFlight.current = request;
    try { return await request; }
    finally { if (inFlight.current === request) inFlight.current = null; }
  }, [id]);

  useEffect(() => {
    if (!dirty || !valid || busy || failure) return;
    const timer = window.setTimeout(() => {
      if (!inFlight.current && !failureRef.current) void save('save');
    }, AUTOSAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [dirty, valid, busy, failure, draft, save]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const autoSaveStatus: AutoSaveStatus = failure ?? (busy ? 'saving' : !dirty ? 'saved' : !valid ? 'incomplete' : 'pending');
  return { page, draft, setDraft, dirty, busy, message, setMessage, error, setError, autoSaveStatus,
    save, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}
