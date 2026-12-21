/** Lets a restored dashboard notice a draft created in the same browser tab. */
export const NEW_DRAFT_KEY = 'gatherly:new-draft';

/** Open a freshly created draft without returning to the start screen. */
export function openNewDraft(id: string) {
  if (!/^inv_(?:[a-f0-9]{32}|[a-z0-9]{8})$/i.test(id)) {
    throw new Error('Invalid invitation ID.');
  }
  try { window.sessionStorage.setItem(NEW_DRAFT_KEY, id); } catch { /* Storage may be blocked. */ }
  const native = (window as Window & { ReactNativeWebView?: { postMessage: (message: string) => void } }).ReactNativeWebView;
  if (native) {
    native.postMessage(JSON.stringify({ type: 'draft-created', id }));
    // Fall back to a normal navigation if the native bridge is unavailable.
    window.setTimeout(() => {
      if (window.location.pathname === '/create') window.location.replace(`/app/i/${encodeURIComponent(id)}`);
    }, 750);
    return;
  }
  window.location.replace(`/app/i/${encodeURIComponent(id)}`);
}
