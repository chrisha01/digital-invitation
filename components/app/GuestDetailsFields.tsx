'use client';

import { useState } from 'react';
import type { GuestInfo } from '@/lib/types';
import styles from './GuestDetailsFields.module.css';

export default function GuestDetailsFields({
  dressCode,
  guestInfo,
  publicEvent,
  onDressCodeChange,
  onChange,
  onImagePick,
  imageUploading = false,
  imageError,
}: {
  dressCode: string;
  guestInfo?: GuestInfo;
  publicEvent: boolean;
  onDressCodeChange: (value: string) => void;
  onChange: (value: GuestInfo) => void;
  onImagePick: (file: File | null) => void;
  imageUploading?: boolean;
  imageError?: string;
}) {
  const info = guestInfo ?? {};
  const hasDetails = Boolean(
    dressCode || info.giftNote || info.registryUrl || info.registryImage || info.parking ||
    info.accessibility || info.customDetails?.some((item) => item.label || item.value),
  );
  const [open, setOpen] = useState(hasDetails);
  const patch = (fields: Partial<GuestInfo>) => onChange({ ...info, ...fields });

  return (
    <details className={styles.disclosure} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span>Guest details</span>
        <small>Dress code, gifts, arrival and access</small>
      </summary>
      <div className={styles.fields}>
        <label className={styles.field}>
          <span>Dress code</span>
          <input className="input" maxLength={160} value={dressCode} onChange={(event) => onDressCodeChange(event.target.value)} placeholder="e.g. Garden party attire" />
        </label>
        <label className={styles.field}>
          <span>Gift note</span>
          <textarea className="input textarea" rows={2} maxLength={500} value={info.giftNote ?? ''} onChange={(event) => patch({ giftNote: event.target.value })} placeholder="Your presence is the best gift…" />
        </label>
        <label className={styles.field}>
          <span>Gift registry link <small>Optional</small></span>
          <input className="input" type="url" maxLength={2048} value={info.registryUrl ?? ''} onChange={(event) => patch({ registryUrl: event.target.value })} placeholder="https://…" />
        </label>
        <div className={styles.product}>
          {info.registryImage ? <img src={info.registryImage} alt="Gift registry product thumbnail" /> : null}
          <div>
            <strong>Product photo</strong>
            <p>Add a thumbnail to show guests what you mean. We won’t fetch images from the registry site.</p>
            <label className={styles.upload}>
              {imageUploading ? 'Uploading…' : info.registryImage ? 'Replace photo' : 'Add product photo'}
              <input type="file" accept="image/*" disabled={imageUploading} onChange={(event) => { onImagePick(event.target.files?.[0] ?? null); event.currentTarget.value = ''; }} />
            </label>
            {info.registryImage ? <button className={styles.remove} type="button" onClick={() => patch({ registryImage: undefined })}>Remove</button> : null}
            {imageError ? <p className={styles.error} role="alert">{imageError}</p> : null}
          </div>
        </div>
        <label className={styles.field}>
          <span>Parking and arrival</span>
          <textarea className="input textarea" rows={2} maxLength={500} value={info.parking ?? ''} onChange={(event) => patch({ parking: event.target.value })} placeholder="Parking, entrance or transit details" />
        </label>
        <label className={styles.field}>
          <span>Accessibility</span>
          <textarea className="input textarea" rows={2} maxLength={500} value={info.accessibility ?? ''} onChange={(event) => patch({ accessibility: event.target.value })} placeholder="Step-free access, seating or other notes" />
        </label>
        <CustomDetails items={info.customDetails ?? []} onChange={(customDetails) => patch({ customDetails })} />
        {publicEvent ? <p className={styles.publicNote}>This information will be visible to anyone who can view your public event.</p> : null}
      </div>
    </details>
  );
}

function CustomDetails({
  items,
  onChange,
}: {
  items: NonNullable<GuestInfo['customDetails']>;
  onChange: (items: NonNullable<GuestInfo['customDetails']>) => void;
}) {
  return (
    <div className={styles.custom}>
      <div className={styles.customHeading}><strong>Something else?</strong><button type="button" disabled={items.length >= 5} onClick={() => onChange([...items, { id: crypto.randomUUID(), label: '', value: '' }])}>Add a detail</button></div>
      {items.map((item, index) => <div className={styles.customRow} key={item.id}>
        <label className={styles.field}><span>Label</span><input className="input" maxLength={60} value={item.label} placeholder="e.g. What to bring" onChange={(event) => onChange(items.map((entry, i) => i === index ? { ...entry, label: event.target.value } : entry))} /></label>
        <label className={styles.field}><span>Details</span><input className="input" maxLength={240} value={item.value} placeholder="Add a short note" onChange={(event) => onChange(items.map((entry, i) => i === index ? { ...entry, value: event.target.value } : entry))} /></label>
        <button type="button" aria-label={`Remove ${item.label || 'custom detail'}`} onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove</button>
      </div>)}
    </div>
  );
}
