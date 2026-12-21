'use client';

import { useState } from 'react';
import GatherlyIcon from './GatherlyIcon';
import styles from './GiftLinkCard.module.css';

export function giftLinkHost(url: string) {
  try {
    const parsed = new URL(url);
    return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password
      ? parsed.hostname.replace(/^www\./, '') : '';
  } catch { return ''; }
}

export type GiftCardData = {
  url: string; title?: string; siteName?: string; image?: string; note?: string;
  quantity?: number; priority?: 'favorite' | 'normal';
};

function GiftImage({ image }: { image?: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(image ? 'loading' : 'error');
  return <span className={styles.media}>
    {image && state !== 'error' && <img src={image} alt="" loading="lazy"
      className={state === 'ready' ? styles.loaded : undefined}
      ref={element => { if (element?.complete && element.naturalWidth) setState('ready'); }}
      onLoad={() => setState('ready')} onError={() => setState('error')} />}
    {state === 'loading' && <span className={styles.skeleton} aria-hidden="true" />}
    {state === 'error' && <span className={styles.placeholder} aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none"><path d="M8 20h32v7H8zM12 27v14h24V27M24 20v21M24 20c-4-1-12-3-12-8 0-3 3-5 6-4 4 1 6 7 6 12Zm0 0c4-1 12-3 12-8 0-3-3-5-6-4-4 1-6 7-6 12Z" /></svg>
    </span>}
  </span>;
}

export default function GiftLinkCard({ url, title, siteName, image, note, quantity, priority, preview = false }: GiftCardData & { preview?: boolean }) {
  const host = giftLinkHost(url);
  if (!host) return null;
  const content = <>
    <GiftImage key={image ?? 'no-image'} image={image} />
    <span className={styles.copy}>
      <span className={styles.site}>{siteName || host}</span>
      <strong>{title || 'View gift registry'}</strong>
      {priority === 'favorite' && <span className={styles.favorite}>Host favorite</span>}
      {quantity !== undefined && quantity > 1 && <span className={styles.quantity}>Quantity wanted · {quantity}</span>}
      {note && <span className={styles.note}>{note}</span>}
      <span className={styles.action}>View product <GatherlyIcon name="external" size={15} /></span>
    </span>
  </>;
  return preview ? <div className={`${styles.card} ${styles.compact}`}>{content}</div>
    : <a className={styles.card} href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{content}</a>;
}

export function GiftLinkList({ gifts, preview = false }: {
  gifts: (GiftCardData & { id: string })[]; preview?: boolean;
}) {
  return <div className={styles.grid}>{gifts.map(gift => <GiftLinkCard key={gift.id} {...gift} preview={preview} />)}</div>;
}
