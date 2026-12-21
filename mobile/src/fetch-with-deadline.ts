/** Bound native API requests while preserving the caller's cancellation signal. */
export async function fetchWithDeadline(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 20000,
): Promise<Response> {
  const signal = init.signal;
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel);
  const timer = setTimeout(() => { timedOut = true; controller.abort(); cleanup(); }, timeoutMs);
  function cleanup() {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    // Keep the deadline and cancellation active through consumption of the body.
    for (const method of ['json', 'text', 'blob', 'arrayBuffer', 'formData'] as const) {
      const read = response[method] as () => Promise<unknown>;
      if (typeof read !== 'function') continue;
      Object.defineProperty(response, method, {
        configurable: true,
        value: async () => {
          try { return await read.call(response); }
          catch (error) {
            if (timedOut) throw new Error('Gatherly took too long to respond. Please try again.');
            throw error;
          } finally { cleanup(); }
        },
      });
    }
    return response;
  } catch (error) {
    cleanup();
    if (timedOut) throw new Error('Gatherly took too long to respond. Please try again.');
    throw error;
  }
}
