'use client';

import { useEffect, useState } from 'react';
import { moderationRequest, type ModerationContext } from './ModerationActions';
import styles from './ModerationActions.module.css';

export default function BlockedAccounts({ context = {}, onlyWhenBlocked = false }: { context?: Partial<ModerationContext>; onlyWhenBlocked?: boolean }) {
  const [blocks, setBlocks] = useState<{ id: string; label: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!onlyWhenBlocked) return;
    let active = true;
    void moderationRequest({}).then(result => {
      if (active) setBlocks(result.blocks);
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Please try again.'); });
    return () => { active = false; };
  }, [onlyWhenBlocked]);
  async function update(blockId?: string) {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (blockId) await moderationRequest(context, { action: 'unblock', blockId, invitationId: context.invitationId });
      const result = await moderationRequest(context);
      setBlocks(result.blocks);
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  if (onlyWhenBlocked && !blocks?.length) return error ? <button type="button" disabled={busy} onClick={() => void update()}>Retry loading privacy settings</button> : null;
  return <div className={styles.actions}>
    {onlyWhenBlocked && <strong>Blocked accounts</strong>}
    {blocks === null ? <button type="button" disabled={busy} onClick={() => void update()}>Manage blocked accounts</button>
      : blocks.length ? blocks.map(block => <div key={block.id} className={styles.actions}>
        <span>{block.label}</span><button type="button" disabled={busy} onClick={() => void update(block.id)}>Unblock</button>
      </div>) : <p>No blocked accounts.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
