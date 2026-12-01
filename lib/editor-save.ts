export type EditorSaveStatus = 'saved' | 'pending' | 'saving' | 'failed';

/** A whole-document PUT queue. Only the server's last acknowledgement is clean. */
export function createEditorSaveQueue(
  initial: string,
  delay: number,
  put: (snapshot: string) => Promise<boolean>,
  report: (status: EditorSaveStatus) => void,
) {
  let latest = initial;
  let confirmed: string | null = initial;
  let inFlight: Promise<boolean> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancelScheduled() {
    clearTimeout(timer);
    timer = undefined;
  }

  async function drain() {
    report('saving');
    while (latest !== confirmed) {
      const snapshot = latest;
      let saved = false;
      try {
        saved = await put(snapshot);
      } catch {
        // A network error may have happened after the server wrote the snapshot.
      }
      cancelScheduled();
      if (!saved) {
        confirmed = null;
        report('failed');
        return false;
      }
      confirmed = snapshot;
    }
    report('saved');
    return true;
  }

  function flush(): Promise<boolean> {
    cancelScheduled();
    if (inFlight) return inFlight;
    if (latest === confirmed) return Promise.resolve(true);
    inFlight = drain().finally(() => { inFlight = null; });
    return inFlight;
  }

  function edit(snapshot: string) {
    if (snapshot === latest) return;
    latest = snapshot;
    // The in-flight drain will pick up the newest edit after its current PUT.
    if (inFlight) return;
    cancelScheduled();
    if (latest === confirmed) {
      report('saved');
      return;
    }
    report('pending');
    timer = setTimeout(() => { void flush(); }, delay);
  }

  return { edit, flush, cancelScheduled, isDirty: () => inFlight !== null || latest !== confirmed };
}
