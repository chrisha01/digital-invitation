import { useId } from 'react';
import type { AdminLookupState } from './actions';
import { PLAN_LABELS, type PlanKey } from '@/lib/plan-caps';
import styles from './admin.module.css';

const messages = {
  idle: 'No account looked up yet.',
  invalid: 'Enter a full email address or exact event ID.',
  'not-found': 'No account or event matched exactly.',
  forbidden: 'Lookup is not available.',
  unavailable: 'Lookup is temporarily unavailable. Try again.',
  found: 'Account found.',
};
const number = new Intl.NumberFormat('en');
const timestamp = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

function planLabel(plan: string) {
  return Object.hasOwn(PLAN_LABELS, plan) ? PLAN_LABELS[plan as PlanKey] : plan || 'Unknown';
}

function recordedAmount(amount: number, currency: string) {
  try {
    const formatter = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'code' });
    const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
    return formatter.format(amount / 10 ** digits);
  } catch {
    return `${number.format(amount)} minor units (${currency || 'currency unknown'})`;
  }
}

function RecordedDate({ value }: { value: string }) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return <>Unknown date</>;
  return <time dateTime={date.toISOString()}>{timestamp.format(date)} UTC</time>;
}

export function LookupResult({ state, pending }: { state: AdminLookupState; pending: boolean }) {
  const isError = !pending && (state.status === 'invalid' || state.status === 'forbidden' || state.status === 'unavailable');

  return (
    <>
      <p role="status" className={isError ? styles.notice : styles.lookupStatus}>
        {pending ? 'Looking up account…' : messages[state.status]}
      </p>
      {!pending && state.status === 'found' && <AccountDetails result={state} />}
    </>
  );
}

export function AccountDetails({ result }: { result: Extract<AdminLookupState, { status: 'found' }> }) {
  const prefix = useId();
  const { account, events, receipts, checkout } = result;
  return (
    <div className={styles.result}>
      <section aria-labelledby={prefix + '-result-title'}>
        <h3 id={prefix + '-result-title'}>{account.name || 'Account details'}</h3>
        <dl className={styles.rows}>
          <div><dt>Email</dt><dd>{account.email}</dd></div>
          <div><dt>Account ID</dt><dd><code>{account.id}</code></dd></div>
          <div><dt>Plan on record</dt><dd>{planLabel(account.plan)}</dd></div>
          <div><dt>Owned invitations</dt><dd>{number.format(account.invitationCount)}</dd></div>
        </dl>
      </section>
      <section aria-labelledby={prefix + '-events-title'}>
        <h3 id={prefix + '-events-title'}>Owned events</h3>
        {events.length > 0 ? <>
          <p className={styles.muted}>Showing {result.eventPage && result.eventPageSize ? `${number.format((result.eventPage - 1) * result.eventPageSize + 1)}–${number.format((result.eventPage - 1) * result.eventPageSize + events.length)}` : number.format(events.length)} of {number.format(account.invitationCount)} owned events. RSVPs and co-hosts are shown as counts only.</p>
          <ul className={styles.records}>
            {events.map((event) => (
              <li key={event.id}>
                <h4>{event.title || 'Untitled event'}</h4>
                <dl className={styles.rows}>
                  <div><dt>Event ID</dt><dd><code>{event.id}</code></dd></div>
                  <div><dt>RSVPs</dt><dd>{number.format(event.rsvpCount)}</dd></div>
                  <div><dt>Co-hosts</dt><dd>{number.format(event.coHostCount)}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        </> : <p className={styles.muted}>{account.invitationCount ? 'No events returned in this view.' : 'No owned events on record.'}</p>}
      </section>
      <section aria-labelledby={prefix + '-checkout-title'}>
        <h3 id={prefix + '-checkout-title'}>Unresolved checkout</h3>
        {checkout ? <>
          <dl className={styles.rows}>
            <div><dt>Recorded status</dt><dd>{checkout.reference ? 'Unresolved' : 'Creation uncertain'}</dd></div>
            <div><dt>Plan</dt><dd>{planLabel(checkout.plan)}</dd></div>
            <div><dt>Checkout reference</dt><dd>{checkout.reference ? <code>{checkout.reference}</code> : 'Not recorded'}</dd></div>
            <div><dt>Created</dt><dd><RecordedDate value={checkout.createdAt} /></dd></div>
          </dl>
          <p className={styles.muted}>This checkout record does not confirm a charge or reflect live provider status.</p>
        </> : <p className={styles.muted}>No unresolved checkout on record.</p>}
      </section>
      <section aria-labelledby={prefix + '-receipts-title'}>
        <h3 id={prefix + '-receipts-title'}>Verified receipts</h3>
        {receipts.length > 0 ? <>
          <p className={styles.muted}>This lookup shows a limited set of recorded receipts, not a full billing history or live provider status.</p>
          <ul className={styles.records}>
            {receipts.map((receipt) => (
              <li key={`${receipt.provider}:${receipt.reference}`}>
                <h4>{planLabel(receipt.plan)}</h4>
                <dl className={styles.rows}>
                  <div><dt>Recorded amount</dt><dd>{recordedAmount(receipt.amount, receipt.currency)}</dd></div>
                  <div><dt>Provider</dt><dd>{receipt.provider}</dd></div>
                  <div><dt>Receipt reference</dt><dd><code>{receipt.reference}</code></dd></div>
                  <div><dt>Recorded</dt><dd><RecordedDate value={receipt.createdAt} /></dd></div>
                </dl>
              </li>
            ))}
          </ul>
        </> : <p className={styles.muted}>No verified receipts on record.</p>}
      </section>
    </div>
  );
}
