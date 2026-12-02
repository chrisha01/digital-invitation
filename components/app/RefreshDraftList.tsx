'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { NEW_DRAFT_KEY } from '@/lib/workspace-draft';

export default function RefreshDraftList({ ids }: { ids: string[] }) {
  const router = useRouter();

  useEffect(() => {
    function checkDraft() {
      let id: string | null;
      try {
        id = window.sessionStorage.getItem(NEW_DRAFT_KEY);
        if (!id) return;
        window.sessionStorage.removeItem(NEW_DRAFT_KEY);
      } catch {
        return;
      }
      // Back can restore a previously visited dashboard's Next router state.
      // The create endpoint already invalidated the server list cache.
      if (!ids.includes(id)) router.refresh();
    }

    checkDraft();
    window.addEventListener('pageshow', checkDraft);
    return () => window.removeEventListener('pageshow', checkDraft);
  }, [ids, router]);

  return null;
}
