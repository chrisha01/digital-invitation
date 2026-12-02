import { useCallback, useEffect, useRef, useState } from 'react';
import { createEditorSaveQueue, type EditorSaveStatus } from '@/lib/editor-save';
import type { Invitation } from '@/lib/types';

export function useInvitationEditor(initial: Invitation, delay: number) {
  const [inv, setInv] = useState(initial);
  const [status, setStatus] = useState<EditorSaveStatus>('saved');
  const [leaving, setLeaving] = useState(false);
  const latest = useRef(initial);
  const mounted = useRef(false);
  const exitInProgress = useRef(false);
  const warn = useCallback((event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = true;
  }, []);
  const [queue] = useState(() => createEditorSaveQueue(JSON.stringify(initial), delay, async (body) => {
    const response = await fetch(`/api/invitations/${initial.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body,
      redirect: 'error',
    });
    return response.ok;
  }, (next) => {
    if (!mounted.current) return;
    // Install the warning in the edit event, not after the next React render.
    if (next === 'saved') window.removeEventListener('beforeunload', warn);
    else window.addEventListener('beforeunload', warn);
    setStatus(next);
  }));

  useEffect(() => {
    mounted.current = true;
    const onRestore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      // Back/Forward can restore an entire editor document, bypassing the
      // fresh server read. Do not let that snapshot become the next PUT.
      window.removeEventListener('beforeunload', warn);
      window.location.reload();
    };
    window.addEventListener('pagehide', queue.cancelScheduled);
    window.addEventListener('pageshow', onRestore);
    return () => {
      mounted.current = false;
      queue.cancelScheduled();
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('pagehide', queue.cancelScheduled);
      window.removeEventListener('pageshow', onRestore);
    };
  }, [queue, warn]);

  const update = useCallback((mutate: (draft: Invitation) => void) => {
    const next = structuredClone(latest.current);
    mutate(next);
    latest.current = next;
    setInv(next);
    queue.edit(JSON.stringify(next));
  }, [queue]);

  async function afterSave(href: string) {
    if (exitInProgress.current) return;
    exitInProgress.current = true;
    setLeaving(true);
    try {
      // Preview, Done and mode changes must not consume a prefetched RSC
      // snapshot from before this save. The destination starts a new document.
      if (await queue.flush() && mounted.current) window.location.assign(href);
    } finally {
      exitInProgress.current = false;
      if (mounted.current) setLeaving(false);
    }
  }

  return { inv, update, status, retry: queue.flush, leaving, afterSave };
}
