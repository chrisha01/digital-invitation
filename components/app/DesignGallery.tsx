'use client';

import { useEffect, useId, useRef, useState } from 'react';
import InvitationCard from '@/components/InvitationCard';
import EnvelopeCard from '@/components/EnvelopeCard';
import type { Invitation } from '@/lib/types';
import StartInvitation from './StartInvitation';
import styles from './DesignGallery.module.css';

type GalleryDesign = {
  name: string;
  isNew?: boolean;
  artwork: Pick<Invitation, 'designSlug' | 'card' | 'envelope'>;
};

const FORM_LABELS: Record<string, string> = {
  classic: 'Classic pocket',
  gatefold: 'Opera gatefold',
  'belly-band': 'Vellum belly band',
  square: 'Square mailer',
  folio: 'Booklet folio',
  slipcase: 'Side-slip sleeve',
  'ribbon-wrap': 'Ribbon wrap',
};

const MOTION_LABELS: Record<string, string> = {
  classic: 'Classic opening',
  quick: 'Quick opening',
  slow: 'Slow reveal',
  wide: 'Wide opening',
  gatefold: 'Side doors swing open',
  band: 'Band slides away',
  pop: 'Springing pocket lift',
  folio: 'Folio folds open',
  slide: 'Sleeve glides away',
  untie: 'Bow unties, card lifts',
};

type Props = {
  groups: { category: string; designs: GalleryDesign[] }[];
  showCategory: boolean;
};

export default function DesignGallery({ groups, showCategory }: Props) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<GalleryDesign | null>(null);

  useEffect(() => {
    // Open after the selected artwork, dialog label and Close button are mounted.
    const dialog = dialogRef.current;
    if (selected && dialog && !dialog.open) {
      dialog.scrollTop = 0;
      dialog.showModal();
    }
  }, [selected]);

  function restoreGalleryFocus() {
    setSelected(null);
    triggerRef.current?.focus({ preventScroll: true });
    triggerRef.current = null;
  }

  return (
    <>
      <div className="m-design-groups">
        {groups.map(({ category, designs }) => (
          <section key={category} className="m-group">
            <h2 className={showCategory ? 'm-group-title' : 'sr-only'}>{category}</h2>
            <div className="m-designs">
              {designs.map((design) => {
                const statusId = `${id}-${design.artwork.designSlug}`;
                return (
                  <div className="m-design" key={design.artwork.designSlug}>
                    {design.isNew ? <span className={styles.newBadge} aria-hidden="true">New</span> : null}
                    <div className="m-design-card" aria-hidden="true">
                      <InvitationCard inv={design.artwork} />
                      <div className="m-design-envelope">
                        <EnvelopeCard
                          envelope={design.artwork.envelope}
                          designSlug={design.artwork.designSlug}
                          guestName="You are invited"
                          showRecipientLabel={false}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`m-design-name ${styles.tileButton}`}
                      aria-label={`Preview ${design.name}${design.isNew ? ' — new design' : ''}`}
                      aria-haspopup="dialog"
                      aria-describedby={statusId}
                      onClick={(event) => {
                        triggerRef.current = event.currentTarget;
                        setSelected(design);
                      }}
                    >
                      {design.name}
                    </button>
                    <span id={statusId} className={`m-design-status ${styles.tileStatus}`}>
                      {FORM_LABELS[design.artwork.envelope.form ?? 'classic']} · {MOTION_LABELS[design.artwork.envelope.openAnimation]}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onClose={restoreGalleryFocus}
      >
        {selected ? (
          <div className={styles.panel}>
            <header className={styles.header}>
              <h2 id={`${id}-title`}>{selected.name}</h2>
              <button type="button" className={`btn btn-ghost ${styles.action}`} aria-label="Close preview" onClick={() => dialogRef.current?.close()}>
                Close
              </button>
            </header>
            <div className={styles.artwork}>
              <InvitationCard inv={selected.artwork} />
            </div>
            <div className={styles.envelopePreview}>
              <EnvelopeCard
                envelope={selected.artwork.envelope}
                designSlug={selected.artwork.designSlug}
                guestName="You are invited"
              />
              <p>{FORM_LABELS[selected.artwork.envelope.form ?? 'classic']} · {MOTION_LABELS[selected.artwork.envelope.openAnimation]}</p>
            </div>
            <footer className={styles.footer}>
              <p id={`${id}-description`}>
                Sample artwork. Use design creates a draft and opens the editor.
              </p>
              <StartInvitation
                design={selected.artwork.designSlug}
                className={`btn btn-primary ${styles.action}`}
                busyLabel="Starting draft…"
              >
                Use design
              </StartInvitation>
            </footer>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
