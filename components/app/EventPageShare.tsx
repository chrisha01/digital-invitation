'use client';

import Link from 'next/link';
import CopyFallback from '@/components/CopyFallback';
import { useCopy } from '@/components/useCopy';

export default function EventPageShare({ id, privateEvent, onGuestList }: { id: string; privateEvent: boolean; onGuestList?: () => void }) {
  const { copy, outcome, clear } = useCopy();
  if (privateEvent) return onGuestList ? <button type="button" onClick={onGuestList}>Share personal links</button>
    : <Link href={`/app/i/${encodeURIComponent(id)}/guests`}>Share personal links</Link>;
  async function share() {
    clear();
    const url = `${window.location.origin}/event-page/${encodeURIComponent(id)}`;
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'Event Page', url }); return; }
      catch (error) { if (error instanceof DOMException && error.name === 'AbortError') return; }
    }
    await copy(url);
  }
  return <div>
    <button type="button" onClick={() => void share()}>Share page</button>
    {outcome?.outcome === 'copied' && <span role="status"> Link copied</span>}
    {outcome?.outcome === 'failed' && <CopyFallback outcome={outcome} />}
  </div>;
}
