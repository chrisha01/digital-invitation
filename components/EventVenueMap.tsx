'use client';

import { useState } from 'react';
import styles from './EventPageView.module.css';

/** Maps are loaded only after the viewer chooses to share the address with Google. */
export default function EventVenueMap({ address, disabled }: { address: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return <div className={styles.venueMap}>
    <button type="button" disabled={disabled} aria-expanded={open} onClick={() => setOpen(value => !value)}>
      {open ? 'Hide map' : 'Show Google map'}
    </button>
    {open && <iframe title="Venue map" loading="lazy" referrerPolicy="no-referrer"
      src={`https://maps.google.com/maps?q=${encodeURIComponent(address)}&output=embed`} />}
  </div>;
}
