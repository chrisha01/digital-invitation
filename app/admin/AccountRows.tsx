'use client';

import { useRef, useState } from 'react';
import type { listAdminAccounts } from '@/lib/admin-data';
import { PLAN_LABELS, type PlanKey } from '@/lib/plan-caps';
import { adminAccountDetailsAction, type AdminLookupState } from './actions';
import { AccountDetails } from './LookupResult';
import styles from './admin.module.css';

type Accounts = Awaited<ReturnType<typeof listAdminAccounts>>['accounts'];
const joinedDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'Asia/Manila' });
const number = new Intl.NumberFormat('en');

export default function AccountRows({ accounts }: { accounts: Accounts }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const [selection, setSelection] = useState<{ id: string; page: number }>();
  const [result, setResult] = useState<AdminLookupState>({ status: 'idle' });

  async function openAccount(id: string, page: number) {
    const current = ++request.current;
    setSelection({ id, page });
    setResult({ status: 'idle' });
    const panel = dialog.current!;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    const response = await adminAccountDetailsAction(id, page).catch(() => ({ status: 'unavailable' as const }));
    if (current === request.current) setResult(response);
  }

  const found = result.status === 'found' ? result : null;
  const page = found?.eventPage ?? 1;
  const pages = found?.eventPageSize ? Math.ceil(found.account.invitationCount / found.eventPageSize) : 1;

  return (
    <>
      <ul aria-label="Registered accounts">
        {accounts.map(account => (
          <li key={account.id}>
            <button type="button" className={styles.accountRow} aria-haspopup="dialog"
              onClick={() => openAccount(account.id, 1)}>
              <span><strong>{account.name || 'Unnamed account'}</strong><small>{account.email}</small></span>
              <span><small>Email</small>{account.verified ? 'Verified' : 'Unverified'}</span>
              <span><small>Plan</small>{Object.hasOwn(PLAN_LABELS, account.plan) ? PLAN_LABELS[account.plan as PlanKey] : account.plan}</span>
              <span><small>Invitations</small>{number.format(account.invitationCount)}</span>
              <span><small>Joined</small><time dateTime={account.joined}>{joinedDate.format(new Date(account.joined))}</time></span>
            </button>
          </li>
        ))}
      </ul>
      <dialog ref={dialog} className={styles.accountDialog} aria-label="Account details"
        onClose={() => { request.current++; setResult({ status: 'idle' }); setSelection(undefined); }}>
        <header className={styles.dialogBar}>
          <strong>Account details</strong>
          <button type="button" onClick={() => dialog.current?.close()}>Close</button>
          {found && pages > 1 && (
            <nav aria-label="Invitation pages">
              <button type="button" disabled={page === 1} onClick={() => openAccount(found.account.id, page - 1)}>Previous</button>
              <span>Invitations · {page} of {pages}</span>
              <button type="button" disabled={page === pages} onClick={() => openAccount(found.account.id, page + 1)}>Next</button>
            </nav>
          )}
        </header>
        {found ? <AccountDetails result={found} /> : (
          <div role="status" className={styles.lookupStatus}>
            {result.status === 'idle' ? 'Loading account details…' :
              result.status === 'forbidden' ? <a href="/admin">Verify admin access again</a> :
              result.status === 'not-found' ? 'This account no longer exists.' :
              <>Could not load this account. {selection && <button type="button" onClick={() => openAccount(selection.id, selection.page)}>Retry</button>}</>}
          </div>
        )}
      </dialog>
    </>
  );
}
