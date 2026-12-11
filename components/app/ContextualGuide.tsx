'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import styles from './ContextualGuide.module.css';

const preferenceKey = 'gatherly.contextual-guides.enabled';
const preferenceEvent = 'gatherly:contextual-guides-changed';

function readEnabled() {
  try {
    return window.localStorage.getItem(preferenceKey) !== 'false';
  } catch {
    return true;
  }
}

function writeEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(preferenceKey, String(enabled));
  } catch {
    // The guide remains usable if browser storage is unavailable.
  }
  window.dispatchEvent(new Event(preferenceEvent));
}

export function GuidePreference() {
  const [enabled, setEnabled] = useState(true);
  useEffect(() => {
    const sync = () => setEnabled(readEnabled());
    sync();
    window.addEventListener(preferenceEvent, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(preferenceEvent, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return (
    <label className={styles.preference}>
      <input
        type="checkbox"
        checked={enabled}
        onChange={(event) => {
          setEnabled(event.target.checked);
          writeEnabled(event.target.checked);
        }}
      />
      Show contextual guides
    </label>
  );
}

export default function ContextualGuide({
  invitationId,
  trigger,
  href,
  title,
  description,
  action,
}: {
  invitationId: string;
  trigger: string | null;
  href: string;
  title: string;
  description: string;
  action: string;
}) {
  const [enabled, setEnabled] = useState(true);
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const dismissalKey = `gatherly.guide-dismissed.${invitationId}.${trigger ?? ''}`;

  useEffect(() => {
    const sync = () => setEnabled(readEnabled());
    sync();
    setReady(true);
    window.addEventListener(preferenceEvent, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(preferenceEvent, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!trigger) return;
    try {
      setDismissed(window.localStorage.getItem(dismissalKey) === 'true');
    } catch {
      setDismissed(false);
    }
  }, [dismissalKey, trigger]);

  if (!ready || !enabled || !trigger || dismissed) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(dismissalKey, 'true');
    } catch {
      // Dismiss for this render even when storage is unavailable.
    }
    setDismissed(true);
  }

  return (
    <aside className={styles.toast} aria-live="polite" aria-label="A helpful next step">
      <div className={styles.copy}>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <div className={styles.actions}>
        <Link className="btn btn-primary btn-small" href={href}>{action}</Link>
        <button className="btn btn-ghost btn-small" type="button" onClick={dismiss}>
          Dismiss
        </button>
        <button
          className={styles.turnOff}
          type="button"
          onClick={() => {
            writeEnabled(false);
            setEnabled(false);
          }}
        >
          Turn off guides
        </button>
      </div>
      <button className={styles.close} type="button" onClick={dismiss} aria-label="Dismiss guide">×</button>
    </aside>
  );
}
