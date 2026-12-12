'use client';

import { useMemo } from 'react';
import EditorSaveFeedback from '@/components/EditorSaveFeedback';
import { useInvitationEditor } from '@/components/useInvitationEditor';
import type { Invitation } from '@/lib/types';
import EventVisibilityToggle from './EventVisibilityToggle';
import styles from './QuickInvitationSetup.module.css';

type Visibility = NonNullable<Invitation['settings']['visibility']>;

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
  const localDate = useMemo(() => toLocalInput(inv.event.startsAt), [inv.event.startsAt]);
  const visibility: Visibility = inv.settings.visibility ?? 'link-only';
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

      const local = new Date(value);
      if (Number.isNaN(local.getTime())) return;
      draft.event.startsAt = local.toISOString();
      draft.event.endsAt = new Date(local.getTime() + 4 * 60 * 60 * 1000).toISOString();
      const dateLayer = draft.card.layers.find((item) => item.name === 'Date');
      const timeLayer = draft.card.layers.find((item) => item.name === 'Time');
      if (dateLayer) {
        dateLayer.text = new Intl.DateTimeFormat(undefined, {
          weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
        }).format(local);
        dateLayer.visible = true;
      }
      if (timeLayer) {
        timeLayer.text = new Intl.DateTimeFormat(undefined, {
          hour: 'numeric', minute: '2-digit',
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

  function setVisibility(value: Visibility) {
    update((draft) => { draft.settings.visibility = value; });
  }

  function setPublicArea(value: string) {
    update((draft) => {
      draft.discoverability = {
        ...draft.discoverability,
        area: value,
      };
    });
  }

  return (
    <main className={`m-page ${styles.page}`}>
      <header className={styles.header}>
        <div>
          <p className="m-eyebrow">QUICK SETUP</p>
          <h1 className="m-title">Finish your invitation</h1>
          <p className="m-sub">Add the essentials now. Customize the card whenever you’re ready.</p>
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
          <span>Occasion <small>Optional</small></span>
          <input className="input" maxLength={100} value={inv.card.layers.find((item) => item.name === 'Occasion')?.text ?? ''} onChange={(event) => setOccasion(event.target.value)} placeholder="e.g. Mayor’s 100th birthday" />
        </label>
        <label className={styles.field}>
          <span>Date and time <small>Optional</small></span>
          <input className="input" type="datetime-local" value={localDate} onChange={(event) => setDateTime(event.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Location <small>Optional</small></span>
          <input className="input" maxLength={160} value={inv.event.location} onChange={(event) => setLocation(event.target.value)} placeholder="Venue or neighborhood" />
        </label>
        <EventVisibilityToggle
          value={visibility}
          onChange={setVisibility}
          idPrefix={`quick-edit-visibility-${inv.id}`}
        />
        {visibility === 'public' ? (
          <label className={styles.field}>
            <span>Public area <small>Optional · shown in Discover</small></span>
            <input className="input" maxLength={100} value={inv.discoverability?.area ?? ''} onChange={(event) => setPublicArea(event.target.value)} placeholder="City or neighborhood" />
          </label>
        ) : null}
        <button type="button" className="btn btn-primary" onClick={() => void afterSave(fullHref)} disabled={leaving}>
          {leaving ? 'Saving…' : 'Open full editor'}
        </button>
      </form>
    </main>
  );
}
