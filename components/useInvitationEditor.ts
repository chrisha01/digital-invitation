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
  const [queue] = useState(() => createEditorSaveQueue(JSON.stringify(initial), delay, async (body) => {
    const response = await fetch(`/api/invitations/${initial.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body,
      redirect: 'error',
    });
    return response.ok;
  }, setStatus));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queue.cancelScheduled();
    };
  }, [queue]);

  useEffect(() => {
    if (status === 'saved') return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!queue.isDirty()) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [queue, status]);

  const update = useCallback((mutate: (draft: Invitation) => void) => {
    const next = structuredClone(latest.current);
    mutate(next);
    latest.current = next;
    setInv(next);
    queue.edit(JSON.stringify(next));
  }, [queue]);

  async function afterSave(action: () => void) {
    if (exitInProgress.current) return;
    exitInProgress.current = true;
    setLeaving(true);
    try {
      if (await queue.flush() && mounted.current) action();
    } finally {
      exitInProgress.current = false;
      if (mounted.current) setLeaving(false);
    }
  }

  return { inv, update, status, retry: queue.flush, leaving, afterSave };
}
