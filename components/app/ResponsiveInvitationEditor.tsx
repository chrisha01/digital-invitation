'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import type { PlanKey } from '@/lib/plan-caps';
import type { Invitation } from '@/lib/types';
import Loading from '@/components/Loading';

function EditorLoading() {
  return <Loading label="Opening the editor…" />;
}

const FullEditor = dynamic(() => import('@/components/Editor'), { loading: EditorLoading });
const QuickSetup = dynamic(() => import('./QuickInvitationSetup'), { loading: EditorLoading });

export default function ResponsiveInvitationEditor({ initial, plan }: { initial: Invitation; plan: PlanKey }) {
  const [mode, setMode] = useState<'full' | 'quick' | null>(null);

  useEffect(() => {
    // Start with the essentials on every screen size. The full canvas editor
    // remains one explicit switch away.
    const requested = new URLSearchParams(window.location.search).get('mode');
    setMode(requested === 'full' ? 'full' : 'quick');
  }, []);

  if (mode === null) return <EditorLoading />;
  if (mode === 'full') return <FullEditor initial={initial} plan={plan} />;
  return <QuickSetup initial={initial} fullHref={`/app/i/${encodeURIComponent(initial.id)}/edit?mode=full`} />;
}
