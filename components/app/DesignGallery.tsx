'use client';

import { useEffect, useId, useRef, useState } from 'react';
import InvitationCard from '@/components/InvitationCard';
import type { Invitation } from '@/lib/types';
import StartInvitation from './StartInvitation';
import styles from './DesignGallery.module.css';

type GalleryDesign = {
  name: string;
  artwork: Pick<Invitation, 'designSlug' | 'card'>;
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
                    <div className="m-design-card" aria-hidden="true">
                      <InvitationCard inv={design.artwork} />
                    </div>
                    <button
                      type="button"
                      className={`m-design-name ${styles.tileButton}`}
                      aria-label={`Preview ${design.name}`}
                      aria-haspopup="dialog"
                      aria-describedby={statusId}
                      onClick={(event) => {
                        triggerRef.current = event.currentTarget;
                        setSelected(design);
                      }}
                    >
                      {design.name}
                    </button>
                    <span id={statusId} className={`m-design-status ${styles.tileStatus}`}>Choose this design</span>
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
