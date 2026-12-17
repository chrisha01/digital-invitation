'use client';

import { useRef, useState } from 'react';
import GiftLinkCard from '@/components/GiftLinkCard';
import type { GuestInfo } from '@/lib/types';
import { uploadImage } from '@/lib/upload-image';
import GiftLinkPreviewControl from './GiftLinkPreviewControl';
import styles from './GuestDetailsFields.module.css';

type Gift = NonNullable<GuestInfo['gifts']>[number];

/** A curated list for guests to browse. No claiming or purchase state is recorded. */
export default function GiftListEditor({ info, onChange }: {
  info: GuestInfo; onChange: (fields: Partial<GuestInfo>) => void;
}) {
  const legacy: Gift[] = info.registryUrl ? [{
    id: 'legacy-registry', url: info.registryUrl, title: info.registryTitle,
    siteName: info.registrySiteName, image: info.registryImage,
  }] : [];
  const gifts = info.gifts ?? legacy;
  const latest = useRef(gifts);
  latest.current = gifts;
  const change = useRef(onChange);
  change.current = onChange;
  const manualTitles = useRef(new Set<string>());
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);

  function replace(next: Gift[]) {
    latest.current = next;
    // Move the old single-link registry into the list on first edit.
    // External legacy thumbnails are validated against registryImage on save.
    const externalLegacyImage = /^https?:\/\//i.test(info.registryImage ?? '');
    change.current({
      gifts: next,
      ...(info.registryUrl ? {
        registryUrl: undefined, registryTitle: undefined, registrySiteName: undefined,
        ...(externalLegacyImage ? {} : { registryImage: undefined }),
      } : {}),
      ...(!info.registryUrl && externalLegacyImage && gifts.some(g => g.image === info.registryImage) &&
        !next.some(g => g.image === info.registryImage) ? { registryImage: undefined } : {}),
    });
  }
  function patch(id: string, fields: Partial<Gift>, expectedUrl?: string) {
    replace(latest.current.map(g => g.id === id && (expectedUrl === undefined || g.url === expectedUrl)
      ? { ...g, ...fields } : g));
  }
  async function upload(id: string, file: File) {
    setError(null);
    if (!file.type.startsWith('image/') || file.size > 3.5 * 1024 * 1024) {
      setError({ id, text: 'Choose an image under 3.5 MB.' }); return;
    }
    setUploading(id);
    try {
      const image = await uploadImage(file);
      if (latest.current.some(g => g.id === id)) patch(id, { image });
    } catch (e) {
      setError({ id, text: e instanceof Error ? e.message : 'Could not upload the photo.' });
    } finally { setUploading(null); }
  }

  return <section className={styles.gifts} aria-label="Gift list">
    <div className={styles.giftsHeading}>
      <div><strong>Gift list</strong><p>Share the gifts you would love to receive.</p></div>
      <span>{gifts.length} / 12</span>
    </div>
    {gifts.map((gift, index) => <fieldset className={styles.giftRow} key={gift.id}>
      <legend>Gift {index + 1}</legend>
      <label className={styles.field}><span>Product or store link</span>
        <input className="input" type="url" maxLength={2048} placeholder="https://…" value={gift.url}
          onChange={e => {
            manualTitles.current.delete(gift.id);
            patch(gift.id, { url: e.target.value, title: undefined, siteName: undefined, image: undefined });
          }} />
      </label>
      <GiftLinkPreviewControl url={gift.url} hasPreview={Boolean(gift.title || gift.image)}
        onImage={image => patch(gift.id, { image }, gift.url)}
        onPreview={preview => patch(gift.id, {
          ...(manualTitles.current.has(gift.id) ? {} : { title: preview.title }),
          siteName: preview.siteName, ...(preview.image ? { image: preview.image } : {}),
        }, gift.url)} />
      {(gift.title || gift.image) && <GiftLinkCard url={gift.url} title={gift.title} siteName={gift.siteName}
        image={gift.image} note={gift.note} quantity={gift.quantity} priority={gift.priority} preview />}
      <label className={styles.field}><span>Gift name</span>
        <input className="input" maxLength={100} value={gift.title ?? ''} placeholder="Filled from the link when available"
          onChange={e => { manualTitles.current.add(gift.id); patch(gift.id, { title: e.target.value }); }} />
      </label>
      <label className={styles.field}><span>Gift note <small>Optional</small></span>
        <textarea className="input textarea" rows={2} maxLength={500} value={gift.note ?? ''}
          placeholder="Size, color, or other preferences" onChange={e => patch(gift.id, { note: e.target.value })} />
      </label>
      <div className={styles.giftOptions}>
        <label className={styles.field}><span>Quantity wanted</span>
          <input className="input" type="number" min={1} max={99} value={gift.quantity ?? 1}
            onChange={e => {
              const quantity = Number(e.target.value);
              if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 99) patch(gift.id, { quantity });
            }} />
        </label>
        <label className={styles.field}><span>Priority</span>
          <select className="input" value={gift.priority ?? 'normal'}
            onChange={e => patch(gift.id, { priority: e.target.value as Gift['priority'] })}>
            <option value="normal">Regular</option><option value="favorite">Favorite</option>
          </select>
        </label>
      </div>
      <div className={styles.giftActions}>
        <label className={styles.upload}>{uploading === gift.id ? 'Uploading…' : gift.image ? 'Replace photo' : 'Add photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" disabled={uploading !== null}
            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(gift.id, file); }} />
        </label>
        {gift.image && <button type="button" onClick={() => patch(gift.id, { image: undefined })}>Remove photo</button>}
        <button type="button" onClick={() => replace(latest.current.filter(g => g.id !== gift.id))}
          aria-label={`Remove gift ${index + 1}`}>Remove gift</button>
      </div>
      {error?.id === gift.id && <p className={styles.error} role="alert">{error.text}</p>}
    </fieldset>)}
    <button className={styles.addGift} type="button" disabled={gifts.length >= 12}
      onClick={() => replace([...latest.current, { id: crypto.randomUUID(), url: '' }])}>Add a gift</button>
  </section>;
}
