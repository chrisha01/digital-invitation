'use client';

import { useActionState } from 'react';
import { lookupAdminAccountAction, type AdminLookupState } from './actions';
import { LookupResult } from './LookupResult';
import styles from './admin.module.css';

const initialState: AdminLookupState = { status: 'idle' };

export default function AccountLookup() {
  const [state, action, pending] = useActionState(lookupAdminAccountAction, initialState, '/admin');

  return (
    <>
      <form action={action} className={styles.form}>
        <label htmlFor="admin-lookup">Exact email or event ID</label>
        <div className={styles.formControls}>
          <input id="admin-lookup" name="query" type="text" required autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} readOnly={pending} />
          <button type="submit" disabled={pending}>{pending ? 'Looking up…' : 'Look up'}</button>
        </div>
      </form>
      <LookupResult state={state} pending={pending} />
    </>
  );
}
