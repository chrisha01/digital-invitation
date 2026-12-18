'use client';

import { useRef, useState } from 'react';
import { isEventBackgroundImage, type EventPageConfig, type EventPageSection } from '@/lib/event-page';
import { eventPageItemId } from '@/lib/event-page-id';
import type { EventPageIssue } from '@/lib/event-page-validation';
import { uploadImage } from '@/lib/upload-image';
import GiftLinkCard from '@/components/GiftLinkCard';
import GiftLinkPreviewControl from './GiftLinkPreviewControl';
import type { GuestGift } from '@/lib/types';
import giftStyles from './GuestDetailsFields.module.css';
import styles from './EventPageEditor.module.css';

type Update = (change: (current: EventPageConfig) => Partial<EventPageConfig>) => void;

/** Optional content is kept in the draft until the host publishes it. */
export default function EventPageExtrasEditor({ section, config, update, uploading, setUploading, suggestedDressCode, invitationGift, issue }: {
  section: EventPageSection; config: EventPageConfig; update: Update; uploading: boolean;
  setUploading: (value: boolean) => void; suggestedDressCode: string;
  invitationGift?: { note?: string; url?: string; image?: string; gifts?: GuestGift[] };
  issue: EventPageIssue | null;
}) {
  const [error, setError] = useState('');
  const manualGiftNames = useRef(new Set<string>());
  const registry = config.registry ?? { note: '', links: [] };
  const dress = config.dressCode ?? { text: config.details?.dressCode ?? '', colors: [] };
  const travel = config.travel ?? { text: config.details?.travel ?? '', links: [] };
  const gallery = config.gallery ?? [];
  const fieldProps = (field: string) => issue?.field === field
    ? { 'aria-invalid': true as const, 'aria-describedby': `event-error-${field}` } : {};
  const fieldError = (field: string) => issue?.field === field
    ? <span id={`event-error-${field}`} className={styles.fieldError} role="alert">{issue.message}</span> : null;

  async function upload(file: File, apply: (current: EventPageConfig, image: string) => Partial<EventPageConfig>) {
    setError(''); setUploading(true);
    try {
      const image = await uploadImage(file);
      if (!isEventBackgroundImage(image)) throw new Error('Image storage must be configured to upload photos.');
      update(current => apply(current, image));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not upload the photo.'); }
    finally { setUploading(false); }
  }
  const feedback = <>{uploading && <p role="status">Uploading photo…</p>}{error && <p role="alert" className={styles.error}>{error}</p>}</>;

  if (section === 'registry') return <>
    <p>Add gift preferences and links guests can open. Leave this section empty to hide it.</p>
    {(invitationGift?.note || invitationGift?.url || invitationGift?.gifts?.length) && <button type="button" onClick={() => update(c => {
      const current = c.registry ?? { note: '', links: [] };
      const gifts: GuestGift[] = invitationGift.gifts?.length ? invitationGift.gifts : invitationGift.url
        ? [{ id: 'legacy', url: invitationGift.url, image: invitationGift.image }] : [];
      const links = [...current.links];
      for (const gift of gifts) {
        if (!gift.url || links.length >= 12 || links.some(l => l.url === gift.url)) continue;
        links.push({
          id: eventPageItemId(), label: gift.title || gift.siteName || 'Gift',
          url: gift.url, title: gift.title, siteName: gift.siteName,
          note: gift.note, quantity: gift.quantity, priority: gift.priority,
          ...(isEventBackgroundImage(gift.image) ? { image: gift.image } : {}),
        });
      }
      return { registry: {
        note: current.note || invitationGift.note || '',
        links,
      } };
    })}>Copy from invitation</button>}
    <label>Gift preferences
      <textarea maxLength={500} placeholder="Your presence is the best gift, or share a preference…"
        value={registry.note} onChange={e => {
          const note = e.target.value;
          update(c => ({ registry: { ...c.registry ?? { links: [] }, note } }));
        }} />
    </label>
    {registry.links.map((link, index) => <fieldset key={link.id}><legend>Registry {index + 1}</legend>
      <label>Gift name<input {...fieldProps(`registry-${index}-label`)} maxLength={100} value={link.title ?? link.label} onChange={e => {
        manualGiftNames.current.add(link.id);
        const label = e.target.value;
        update(c => ({ registry: { note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id ? { ...l, label, title: label } : l) } }));
      }} />{fieldError(`registry-${index}-label`)}</label>
      <label>Link<input {...fieldProps(`registry-${index}-url`)} type="url" maxLength={2048} placeholder="https://" value={link.url} onChange={e => {
        manualGiftNames.current.delete(link.id);
        const url = e.target.value;
        update(c => ({ registry: { note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id
          ? { ...l, url, title: undefined, siteName: undefined, ...(l.title ? { image: undefined } : {}) } : l) } }));
      }} />{fieldError(`registry-${index}-url`)}</label>
      <GiftLinkPreviewControl url={link.url} hasPreview={Boolean(link.title || link.image)} managedOnly onImage={image => update(c => ({
        registry: { note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id && l.url === link.url ? { ...l, image } : l) },
      }))} onPreview={preview => update(c => ({
        registry: { note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id && l.url === link.url
          ? { ...l, label: !l.label || l.label === 'Gift' || l.label === 'Gift registry' ? preview.title : l.label,
            title: manualGiftNames.current.has(link.id) ? l.title : preview.title,
            siteName: preview.siteName, ...(preview.image ? { image: preview.image } : {}) } : l) },
      }))} />
      {(link.title || link.image) && <GiftLinkCard url={link.url} title={link.title || link.label} siteName={link.siteName}
        image={link.image} note={link.note} quantity={link.quantity} priority={link.priority} preview />}
      <label>Gift note<textarea maxLength={500} rows={2} placeholder="Size, color, or other preferences" value={link.note ?? ''}
        onChange={e => { const note = e.target.value; update(c => ({ registry: {
          note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id ? { ...l, note } : l),
        } })); }} /></label>
      <div className={giftStyles.giftOptions}>
        <label>Quantity wanted<input type="number" min={1} max={99} value={link.quantity ?? 1} onChange={e => {
          const quantity = Number(e.target.value);
          if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 99) update(c => ({ registry: {
            note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id ? { ...l, quantity } : l),
          } }));
        }} /></label>
        <label>Priority<select value={link.priority ?? 'normal'} onChange={e => {
          const priority = e.target.value as 'normal' | 'favorite';
          update(c => ({ registry: { note: c.registry?.note ?? '',
            links: (c.registry?.links ?? []).map(l => l.id === link.id ? { ...l, priority } : l) } }));
        }}><option value="normal">Regular</option><option value="favorite">Favorite</option></select></label>
      </div>
      <label>{link.image ? 'Replace thumbnail' : 'Optional thumbnail'}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={uploading} onChange={e => {
          const file = e.target.files?.[0]; e.target.value = '';
          if (file) void upload(file, (c, image) => ({ registry: { note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id ? { ...l, image } : l) } }));
        }} />
      </label>
      {link.image && <button type="button" onClick={() => update(c => ({ registry: {
        note: c.registry?.note ?? '', links: (c.registry?.links ?? []).map(l => l.id === link.id ? { ...l, image: undefined } : l),
      } }))}>Remove thumbnail</button>}
      <button type="button" onClick={() => update(c => ({ registry: {
        note: c.registry?.note ?? '', links: (c.registry?.links ?? []).filter(l => l.id !== link.id),
      } }))}>Remove gift</button>
    </fieldset>)}
    <button type="button" disabled={registry.links.length >= 12} onClick={() => update(c => ({ registry: {
      note: c.registry?.note ?? '', links: [...(c.registry?.links ?? []), { id: eventPageItemId(), label: '', url: '' }],
    } }))}>Add a gift</button>
    {feedback}
  </>;

  if (section === 'dressCode') return <>
    <p>Describe the dress code and optionally share a palette.</p>
    <label>Dress code<textarea maxLength={500} placeholder="e.g. Garden formal" value={dress.text}
      onChange={e => { const text = e.target.value; update(c => ({ dressCode: { text, colors: c.dressCode?.colors ?? [] } })); }} /></label>
    {!dress.text && suggestedDressCode && <button type="button" onClick={() => update(c => ({ dressCode: {
      text: suggestedDressCode, colors: c.dressCode?.colors ?? [],
    } }))}>Use invitation dress code</button>}
    {dress.colors.map((color, index) => <div className={styles.paletteRow} key={index}>
      <label>Color {index + 1}<input type="color" value={color} onChange={e => {
        const value = e.target.value;
        update(c => ({ dressCode: { text: c.dressCode?.text ?? dress.text, colors: (c.dressCode?.colors ?? []).map((v, i) => i === index ? value : v) } }));
      }} /></label>
      <button type="button" onClick={() => update(c => ({ dressCode: {
        text: c.dressCode?.text ?? dress.text, colors: (c.dressCode?.colors ?? []).filter((_, i) => i !== index),
      } }))}>Remove color</button>
    </div>)}
    <button type="button" disabled={dress.colors.length >= 8} onClick={() => update(c => ({ dressCode: {
      text: c.dressCode?.text ?? dress.text, colors: [...(c.dressCode?.colors ?? []), '#c4a789'],
    } }))}>Add color</button>
  </>;

  if (section === 'travel') return <>
    <p>Share arrival tips, parking or accommodation information.</p>
    <label>Travel notes<textarea maxLength={1000} value={travel.text} onChange={e => {
      const text = e.target.value;
      update(c => ({ travel: { text, links: c.travel?.links ?? [] } }));
    }} /></label>
    {travel.links.map((link, index) => <fieldset key={link.id}><legend>Travel link {index + 1}</legend>
      <label>Label<input {...fieldProps(`travel-${index}-label`)} maxLength={100} value={link.label} onChange={e => {
        const label = e.target.value;
        update(c => ({ travel: { text: c.travel?.text ?? '', links: (c.travel?.links ?? []).map(l => l.id === link.id ? { ...l, label } : l) } }));
      }} />{fieldError(`travel-${index}-label`)}</label>
      <label>URL<input {...fieldProps(`travel-${index}-url`)} type="url" maxLength={2048} placeholder="https://" value={link.url} onChange={e => {
        const url = e.target.value;
        update(c => ({ travel: { text: c.travel?.text ?? '', links: (c.travel?.links ?? []).map(l => l.id === link.id ? { ...l, url } : l) } }));
      }} />{fieldError(`travel-${index}-url`)}</label>
      <button type="button" onClick={() => update(c => ({ travel: {
        text: c.travel?.text ?? '', links: (c.travel?.links ?? []).filter(l => l.id !== link.id),
      } }))}>Remove link</button>
    </fieldset>)}
    <button type="button" disabled={travel.links.length >= 12} onClick={() => update(c => ({ travel: {
      text: c.travel?.text ?? '', links: [...(c.travel?.links ?? []), { id: eventPageItemId(), label: '', url: '' }],
    } }))}>Add travel link</button>
  </>;

  if (section === 'gallery') return <>
    <p>Upload up to 12 photos you want guests to see when this page is published.</p>
    {gallery.map((photo, index) => <fieldset key={photo.id}><legend>Photo {index + 1}</legend>
      <img className={styles.extraThumbnail} src={photo.image} alt="" />
      <label>Caption<input maxLength={200} value={photo.caption} onChange={e => {
        const caption = e.target.value;
        update(c => ({ gallery: (c.gallery ?? []).map(p => p.id === photo.id ? { ...p, caption } : p) }));
      }} /></label>
      <button type="button" onClick={() => update(c => ({ gallery: (c.gallery ?? []).filter(p => p.id !== photo.id) }))}>Remove photo</button>
    </fieldset>)}
    <label>Add a photo<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
      disabled={uploading || gallery.length >= 12} onChange={e => {
        const file = e.target.files?.[0]; e.target.value = '';
        if (file) void upload(file, (c, image) => ({ gallery: [...(c.gallery ?? []), { id: eventPageItemId(), image, caption: '' }].slice(0, 12) }));
      }} /></label>
    {feedback}
  </>;
  return null;
}
