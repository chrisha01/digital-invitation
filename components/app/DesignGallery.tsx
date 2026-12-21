'use client';

import { useEffect, useId, useRef, useState } from 'react';
import InvitationCard from '@/components/InvitationCard';
import EnvelopeCard from '@/components/EnvelopeCard';
import ImmersivePreview from '@/components/immersive/ImmersivePreview';
import { isImmersiveId } from '@/components/immersive/scene-types';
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
  'botanical-unfold': 'Seal releases, folds open',
  'bunny-unfurl': 'Ears unfold, pocket dips',
  'picnic-unpack': 'Wrap slips, flap lifts',
  'party-pop': 'Box tabs pop, card rises',
  'seed-sprout': 'Packet opens, sprout draws in',
  'starburst-fold': 'Star points unfold outward',
};

const TEMPLATE_DETAILS: Record<string, { construction: string; opening: string }> = {
  'immersive-imperial-vault': { construction: 'Metal vault', opening: 'Lock turns, bolts retract, doors open' },
  'immersive-celestial-letter': { construction: 'Constellation envelope', opening: 'Crescent releases, flap lifts' },
  'immersive-secret-garden': { construction: 'Botanical petal shell', opening: 'Petals unfold from their roots' },
  'immersive-grand-theatre': { construction: 'Velvet stage', opening: 'Curtains gather into the wings' },
  'immersive-crystal-chamber': { construction: 'Faceted crystal chamber', opening: 'Crystal facets open in sequence' },
  'immersive-japanese-puzzle': { construction: 'Kumiko keepsake box', opening: 'Latch releases sliding panels' },
  'halloween-window': { construction: 'Lantern window', opening: 'Window lifts open' },
  'lunar-red-packet': { construction: 'Red packet sleeve', opening: 'Sleeve slides away' },
  'diwali-lantern': { construction: 'Diya keepsake', opening: 'Lamp cover lifts' },
  'eid-accordion': { construction: 'Scalloped arch', opening: 'Arch leaves unfold' },
  'diploma-scroll': { construction: 'Parchment scroll', opening: 'Ribbon releases' },
  'spring-petal-fold': { construction: 'Petal fold', opening: 'Paper petals part' },
  'bunny-post': { construction: 'Bunny-ear pocket', opening: 'Ears unfold, pocket dips' },
  'picnic-pocket': { construction: 'Gingham picnic wrap', opening: 'Wrap slips, flap lifts' },
  'party-pop-carton': { construction: 'Pop-up party carton', opening: 'Box tabs pop, card rises' },
  'little-sprout-packet': { construction: 'Seed packet', opening: 'Packet opens, sprout draws in' },
  'star-mail': { construction: 'Four-point keepsake', opening: 'Star points unfold outward' },
  'heirloom-folio': { construction: 'Bound cotton folio', opening: 'Seal lifts, cover turns' },
  'silk-veil': { construction: 'Glassine and silk wrap', opening: 'Band slips, veil parts' },
  'grand-affair': { construction: 'Velvet keepsake box', opening: 'Hinged lid opens' },
  'secret-garden': { construction: 'Engraved garden gatefold', opening: 'Doors part in sequence' },
  'postmark-letter': { construction: 'Folded correspondence', opening: 'Letter opens from both ends' },
  'sculpture-lock': { construction: 'Interlocking paper sculpture', opening: 'Lock lifts, planes unfold' },
  'celestial-aperture': { construction: 'Orbital midnight folio', opening: 'Cover turns on an orbit' },
  'wonderland-theatre': { construction: 'Paper theatre', opening: 'Wings and valance rise' },
  'origami-star': { construction: 'Four-facet origami', opening: 'Facets unfold in sequence' },
  'epoque-lace': { construction: 'Oval lace overlay', opening: 'Pearl clasp and veil release' },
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
                const envelopeTemplate = design.artwork.envelope.templateId
                  ? TEMPLATE_DETAILS[design.artwork.envelope.templateId]
                  : undefined;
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
                          showRecipientName={false}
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
                      {envelopeTemplate?.construction ?? FORM_LABELS[design.artwork.envelope.form ?? 'classic']} · {envelopeTemplate?.opening ?? MOTION_LABELS[design.artwork.envelope.openAnimation]}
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
              {isImmersiveId(selected.artwork.envelope.templateId) ? <ImmersivePreview
                key={selected.artwork.designSlug} kind={selected.artwork.envelope.templateId}
                envelope={selected.artwork.envelope} recipient="You are invited"
                card={<InvitationCard inv={selected.artwork} />} /> : <EnvelopeCard
                envelope={selected.artwork.envelope}
                designSlug={selected.artwork.designSlug}
                guestName="You are invited"
              />}
              <p>{TEMPLATE_DETAILS[selected.artwork.envelope.templateId ?? '']?.construction ?? FORM_LABELS[selected.artwork.envelope.form ?? 'classic']} · {TEMPLATE_DETAILS[selected.artwork.envelope.templateId ?? '']?.opening ?? MOTION_LABELS[selected.artwork.envelope.openAnimation]}</p>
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
