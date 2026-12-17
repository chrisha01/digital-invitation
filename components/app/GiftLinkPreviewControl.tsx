'use client';

import { useEffect, useRef, useState } from 'react';
import { giftLinkHost } from '@/components/GiftLinkCard';
import { isEventBackgroundImage } from '@/lib/event-page';
import { uploadImage } from '@/lib/upload-image';
import styles from './GiftLinkPreviewControl.module.css';

type Preview = { title: string; siteName: string; image?: string };

async function storePreviewImage(data: string, managedOnly: boolean) {
  const [header, base64] = data.split(',');
  const type = /^data:(image\/(?:jpeg|png|webp|gif|avif));base64$/.exec(header)?.[1];
  if (!type || !base64) throw new Error('Unsupported image');
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const image = await uploadImage(new File([bytes], 'gift-preview', { type }));
  if (managedOnly && !isEventBackgroundImage(image)) throw new Error('Image storage is unavailable');
  return image;
}

/** Fetch automatically after a URL settles, preserving any existing preview. */
export default function GiftLinkPreviewControl({ url, onPreview, onImage, hasPreview = false, managedOnly = false }: {
  url: string; onPreview: (preview: Preview) => void; onImage: (image: string) => void;
  hasPreview?: boolean; managedOnly?: boolean;
}) {
  const initial = useRef({ url, hasPreview });
  const changed = useRef(false);
  const callback = useRef(onPreview);
  callback.current = onPreview;
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'limited'>('idle');
  const [imageUrl, setImageUrl] = useState('');
  const [imageStatus, setImageStatus] = useState<'idle' | 'loading' | 'error' | 'saved'>('idle');
  const imageCallback = useRef(onImage);
  imageCallback.current = onImage;
  const currentUrl = useRef(url);
  currentUrl.current = url;
  async function addImage() {
    const target = url;
    setImageStatus('loading');
    try {
      const response = await fetch('/api/gift-link-preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: imageUrl.trim(), imageOnly: true }),
      });
      if (!response.ok) throw new Error('Image unavailable');
      const data = await response.json() as { imageData: string };
      const image = await storePreviewImage(data.imageData, managedOnly);
      if (currentUrl.current === target) { imageCallback.current(image); setImageStatus('saved'); }
    } catch { setImageStatus('error'); }
  }
  useEffect(() => { setImageUrl(''); setImageStatus('idle'); }, [url]);
  useEffect(() => {
    if (url !== initial.current.url) changed.current = true;
    if (!giftLinkHost(url) || (!changed.current && initial.current.hasPreview)) {
      setStatus('idle'); return;
    }
    setStatus('loading');
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setStatus('loading');
      try {
        const response = await fetch('/api/gift-link-preview', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }), signal: controller.signal,
        });
        if (!response.ok) throw new Error('Preview unavailable');
        const data = await response.json() as { title: string; siteName: string; imageData?: string; imageUnavailable?: boolean };
        let image: string | undefined;
        if (data.imageData && !controller.signal.aborted && currentUrl.current === url) {
          try {
            image = await storePreviewImage(data.imageData, managedOnly);
          } catch { /* Keep the text preview if storing the image fails. */ }
        }
        if (!controller.signal.aborted && currentUrl.current === url) {
          callback.current({ title: data.title, siteName: data.siteName, image });
          setStatus(data.imageUnavailable ? 'limited' : 'idle');
        }
      } catch {
        if (!controller.signal.aborted) setStatus('error');
      }
    }, 500);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [url, managedOnly]);
  if (!giftLinkHost(url)) return null;
  return <div style={{ display: 'grid', justifyItems: 'start', gap: 6 }}>
    {status === 'loading' && <div role="status" aria-label="Loading link preview">
      <div className={styles.skeleton} aria-hidden="true"><span /><div className={styles.lines}><i /><i /></div></div>
    </div>}
    {status === 'error' && <small role="status">This store does not provide a preview. You can still add a photo.</small>}
    {status === 'limited' && <small role="status">Shopee blocked the product photo. The title comes from the link. Add a product photo to complete the card.</small>}
    <details>
      <summary>Add photo from image link</summary>
      <label>Direct image URL
        <input className="input" type="url" value={imageUrl} onChange={e => { setImageUrl(e.target.value); setImageStatus('idle'); }}
          placeholder="https://…/product.jpg" />
      </label>
      <button type="button" disabled={!giftLinkHost(imageUrl) || imageStatus === 'loading'} onClick={() => void addImage()}>
        {imageStatus === 'loading' ? 'Adding photo…' : 'Add photo'}
      </button>
      {imageStatus === 'error' && <small role="alert">Could not add this image. Use a direct image link or upload a photo.</small>}
      {imageStatus === 'saved' && <small role="status">Photo added.</small>}
    </details>
  </div>;
}
