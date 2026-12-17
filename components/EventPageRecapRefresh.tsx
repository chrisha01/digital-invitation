'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Refresh the published snapshot when its scheduled recap becomes available. */
export default function EventPageRecapRefresh({ endsAt }: { endsAt: string }) {
  const router = useRouter();
  useEffect(() => {
    const end = Date.parse(endsAt);
    if (!Number.isFinite(end)) return;
    let timer: number;
    const wait = () => {
      const remaining = end - Date.now() + 1000;
      if (remaining <= 0) { router.refresh(); return; }
      timer = window.setTimeout(wait, Math.min(remaining, 2_147_000_000));
    };
    wait();
    return () => window.clearTimeout(timer);
  }, [endsAt, router]);
  return null;
}
