import { useEffect, useState } from 'react';
import { api, type Invitation } from './api';
import { setupChecks } from './setup-progress';

/** The launcher describes the most recently updated invitation, like the guide's default selection. */
export function useGuideAttention(token: string | null, enabled: boolean, screen: string, guideOpen: boolean, sharedIds?: string[]) {
  const [snapshot, setSnapshot] = useState<{ token: string; items: Invitation[] } | null>(null);
  useEffect(() => {
    if (!token || !enabled || guideOpen) return;
    const controller = new AbortController();
    api.invitations(token, controller.signal).then(({ invitations }) => {
      if (!controller.signal.aborted) setSnapshot({ token, items: invitations });
    }).catch(() => { if (!controller.signal.aborted) setSnapshot(null); });
    return () => controller.abort();
  }, [token, enabled, screen, guideOpen]);
  if (!token || !enabled || snapshot?.token !== token) return null;
  const latest = [...snapshot.items].sort((a, b) => (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0))[0];
  if (!latest) return 1;
  const shared = Boolean(sharedIds?.includes(latest.id));
  return setupChecks(latest, null, shared).slice(0, 4).filter(check => check.state !== 'complete').length;
}
