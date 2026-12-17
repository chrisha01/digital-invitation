'use client';

import { useMemo, useState } from 'react';
import EditorSaveFeedback from '@/components/EditorSaveFeedback';
import { useInvitationEditor } from '@/components/useInvitationEditor';
import type { Invitation } from '@/lib/types';
import { localTimeToIso, zonedInputValue } from '@/lib/zoned-time';
import styles from './QuickInvitationSetup.module.css';


function toLocalInput(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function QuickInvitationSetup({
  initial,
  fullHref,
}: {
  initial: Invitation;
  fullHref: string;
}) {
  const { inv, update, status, retry, leaving, afterSave } = useInvitationEditor(initial, 700);
  const [dateError, setDateError] = useState('');
  const localDate = useMemo(() => inv.event.timeZone
    ? zonedInputValue(inv.event.startsAt, inv.event.timeZone) : toLocalInput(inv.event.startsAt),
  [inv.event.startsAt, inv.event.timeZone]);
  const invitationHref = `/app/i/${encodeURIComponent(inv.id)}`;

  function setTitle(value: string) {
    update((draft) => {
      draft.title = value;
      draft.event.title = value;
      const layer = draft.card.layers.find((item) => item.name === 'Hosts');
      if (layer) {
        layer.text = value;
        layer.visible = Boolean(value.trim());
      }
    });
  }

  function setOccasion(value: string) {
    update((draft) => {
      const layer = draft.card.layers.find((item) => item.name === 'Occasion');
      if (layer) {
        layer.text = value;
        layer.visible = Boolean(value.trim());
      }
    });
  }

  function setDateTime(value: string) {
    let instant: string;
    try {
      instant = inv.event.timeZone ? localTimeToIso(value, inv.event.timeZone)
        : value ? new Date(value).toISOString() : '';
      setDateError('');
    } catch (error) {
      setDateError(error instanceof Error ? error.message : 'Choose a valid time.');
      return;
    }
    update((draft) => {
      if (!value) {
        draft.event.startsAt = '';
        draft.event.endsAt = '';
        for (const name of ['Date', 'Time']) {
          const layer = draft.card.layers.find((item) => item.name === name);
          if (layer) {
            layer.text = '';
            layer.visible = false;
          }
        }
        return;
      }

      const local = new Date(instant);
      if (Number.isNaN(local.getTime())) return;
      draft.event.startsAt = local.toISOString();
      draft.event.endsAt = new Date(local.getTime() + 4 * 60 * 60 * 1000).toISOString();
      const dateLayer = draft.card.layers.find((item) => item.name === 'Date');
      const timeLayer = draft.card.layers.find((item) => item.name === 'Time');
      if (dateLayer) {
        dateLayer.text = new Intl.DateTimeFormat(undefined, {
          weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: draft.event.timeZone,
        }).format(local);
        dateLayer.visible = true;
      }
      if (timeLayer) {
        timeLayer.text = new Intl.DateTimeFormat(undefined, {
          hour: 'numeric', minute: '2-digit', timeZone: draft.event.timeZone,
        }).format(local);
        timeLayer.visible = true;
      }
    });
  }

  function setLocation(value: string) {
    update((draft) => {
      draft.event.location = value;
      const layer = draft.card.layers.find((item) => item.name === 'Venue');
      if (layer) {
        layer.text = value;
        layer.visible = Boolean(value.trim());
      }
    });
  }

  return (
    <main className={`m-page ${styles.page}`}>
      <header className={styles.header}>
        <div>
          <h1 className="m-title">Finish your invitation</h1>
        </div>
        <div className={styles.headerActions}>
          <EditorSaveFeedback status={status} retry={retry} className="m-edit-live" />
          <button type="button" className="btn btn-ghost" onClick={() => void afterSave(invitationHref)} disabled={leaving}>
            {leaving ? 'Saving…' : 'Done'}
          </button>
        </div>
      </header>

      <form className={styles.form} onSubmit={(event) => event.preventDefault()}>
        <label className={styles.field}>
          <span>Event title</span>
          <input className="input" maxLength={100} value={inv.event.title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. The Mayor" />
        </label>
        <label className={styles.field}>
          <span>Occasion</span>
          <input className="input" maxLength={100} value={inv.card.layers.find((item) => item.name === 'Occasion')?.text ?? ''} onChange={(event) => setOccasion(event.target.value)} placeholder="e.g. Birthday" />
        </label>
        <label className={styles.field}>
          <span>Date and time</span>
          <input className="input" type="datetime-local" value={localDate} onChange={(event) => setDateTime(event.target.value)} />
          {dateError && <span role="alert">{dateError}</span>}
        </label>
        <label className={styles.field}>
          <span>Location</span>
          <input className="input" maxLength={160} value={inv.event.location} onChange={(event) => setLocation(event.target.value)} placeholder="Venue or neighborhood" />
        </label>
        <p className="m-meta">Invitations are private. Manage discovery from the Event Page editor.</p>
        <button type="button" className="btn btn-primary" onClick={() => void afterSave(fullHref)} disabled={leaving}>
          {leaving ? 'Saving…' : 'Open full editor'}
        </button>
      </form>
    </main>
  );
}
