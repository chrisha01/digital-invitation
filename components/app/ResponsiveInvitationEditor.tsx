'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import type { PlanKey } from '@/lib/plan-caps';
import type { Invitation } from '@/lib/types';

function EditorLoading() {
  return <p className="m-page" role="status">Opening the editor…</p>;
}

const FullEditor = dynamic(() => import('@/components/Editor'), { loading: EditorLoading });
const SimpleEditor = dynamic(() => import('./AppCardEditor'), { loading: EditorLoading });

export default function ResponsiveInvitationEditor({ initial, plan }: { initial: Invitation; plan: PlanKey }) {
  const [mode, setMode] = useState<'full' | 'simple' | null>(null);

  useEffect(() => {
    // Match the workspace breakpoint after hydration. Select once per visit so
    // resizing never replaces a mounted autosaver or loses the editor's state.
    const full = window.matchMedia('(min-width: 1024px)').matches;
    setMode((selected) => selected ?? (full ? 'full' : 'simple'));
  }, []);

  if (mode === null) return <EditorLoading />;
  const Editor = mode === 'full' ? FullEditor : SimpleEditor;
  return <Editor initial={initial} plan={plan} />;
}
