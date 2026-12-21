'use client';

import GatherlyIcon from '@/components/GatherlyIcon';
import Link from 'next/link';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import GuestView from '@/components/GuestView';
import InvitationCard from '@/components/InvitationCard';
import type { GuestFacingInvitation, GuestPageViewer } from '@/lib/guest-view';
import type { Invitation } from '@/lib/types';
import SampleReply, { type SampleReplyChoice } from './SampleReply';
import { getTourArrival, getTourJump } from './tour-arrival';
import styles from './GuideSteps.module.css';

const chapters = [
  { id: 'design', label: 'Design', title: 'Design it', body: 'Choose a card, add the event details, and make the envelope your own.' },
  { id: 'reply', label: 'Guest reply', title: 'Share the link', body: 'Send it by text or email. Guests can open the invitation and reply without an account.' },
  { id: 'list', label: 'Host list', title: 'See who’s coming', body: 'See who replied, how many seats to set, and who still needs a nudge.' },
] as const;

const TOUR_SCROLL_MEDIA = [
  '(min-width: 900px) and (min-height: 730px) and (prefers-reduced-motion: no-preference)',
].join(', ');
const TOUR_NARROW_MEDIA = '(max-width: 899px)';

function narrowTrigger(preview: HTMLDivElement | null, narrow: boolean) {
  if (!preview || !narrow) return undefined;
  const inset = Number.parseFloat(getComputedStyle(preview).top);
  return Number.isFinite(inset) ? inset + 28 : undefined;
}

type SampleStatus = SampleReplyChoice | 'pending';
const statuses: Record<SampleStatus, string> = {
  yes: 'Attending',
  pending: 'Awaiting reply',
  maybe: 'Maybe',
  no: 'Declined',
};

type Card = Pick<Invitation, 'designSlug' | 'card'>;

export default function GuideSteps({ sample, viewer, alternate }: {
  sample: GuestFacingInvitation;
  viewer: GuestPageViewer;
  alternate: Card;
}) {
  const steps = useRef<HTMLOListElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const currentIndex = useRef(0);
  const [arrival, setArrival] = useState({ enabled: false, activeIndex: 0 });
  const [alternateDesign, setAlternateDesign] = useState(false);
  const [reply, setReply] = useState<SampleStatus>('pending');
  const active = chapters[arrival.activeIndex].id;
  const design = alternateDesign ? alternate : sample;

  useEffect(() => {
    const scrollMotion = window.matchMedia(TOUR_SCROLL_MEDIA);
    let frame = 0;
    const track = () => {
      frame = 0;
      if (!scrollMotion.matches || !steps.current) {
        setArrival((previous) => previous.enabled ? { ...previous, enabled: false } : previous);
        return;
      }
      // Measure the copy's layout position, not the padded row or its animated children.
      const tops = Array.from(steps.current.children, (step) => (step.firstElementChild ?? step).getBoundingClientRect().top);
      const height = window.innerHeight;
      const activeIndex = getTourArrival(currentIndex.current, tops, height);
      if (activeIndex !== currentIndex.current) {
        // If the reader scrolled away with focus inside the sample, hand it
        // back to the picker before hiding that panel. Don't move the page.
        if (stage.current?.contains(document.activeElement)) {
          picker.current?.querySelectorAll('button')[activeIndex]?.focus({ preventScroll: true });
        }
        currentIndex.current = activeIndex;
      }
      setArrival((previous) => previous.enabled && activeIndex === previous.activeIndex ? previous : { activeIndex, enabled: true });
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(track); };
    track();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    scrollMotion.addEventListener('change', queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      scrollMotion.removeEventListener('change', queue);
    };
  }, []);

  function choose(activeIndex: number) {
    const enabled = window.matchMedia(TOUR_SCROLL_MEDIA).matches;
    currentIndex.current = activeIndex;
    setArrival({ enabled, activeIndex });
    const chapter = steps.current?.children[activeIndex]?.firstElementChild;
    if (enabled && chapter) {
      // Move straight to the chapter so a jump past a step doesn't flash its
      // preview. The arriving copy and panel still use their normal fade.
      const trigger = narrowTrigger(preview.current, window.matchMedia(TOUR_NARROW_MEDIA).matches);
      window.scrollBy({ top: getTourJump(chapter.getBoundingClientRect().top, window.innerHeight, trigger), behavior: 'instant' });
    } else if (!window.matchMedia(TOUR_NARROW_MEDIA).matches) {
      // The preview isn't sticky here. Keep its controls and the selected
      // panel together in the viewport instead of jumping to detached copy.
      preview.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }

  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' || !window.matchMedia(TOUR_NARROW_MEDIA).matches) return;
    swipeStart.current = { x: event.clientX, y: event.clientY };
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || event.pointerType === 'mouse') return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    const next = currentIndex.current + (dx < 0 ? 1 : -1);
    if (next >= 0 && next < chapters.length) choose(next);
  }
  const guests: { name: string; status: SampleStatus; detail?: string }[] = [
    { name: 'Guest 01', status: 'yes', detail: '2 seats' },
    { name: 'Guest 02', status: reply, detail: reply === 'yes' ? '1 seat' : undefined },
    { name: 'Guest 03', status: 'no' },
  ];

  return (
    <div className={styles.tour}>
      <ol className={styles.chapters} ref={steps} data-scroll-reveal={arrival.enabled || undefined}>
        {chapters.map(({ id, title, body }, index) => (
          <li className={`guide-step ${styles.chapter}`} key={id} data-active={index === arrival.activeIndex}>
            <div className={styles.chapterContent}>
              <span className="step-no" aria-hidden="true">0{index + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div ref={preview} className={`tour-preview ${styles.preview}`} role="region" aria-label="Product preview">
        <div className={styles.masthead}>
          <span className="guide-panel-label">Interactive sample</span>
        </div>
        <div className={styles.picker} ref={picker} role="group" aria-label="Preview steps">
          {chapters.map(({ id, label }, index) => (
            <button type="button" key={id} aria-controls={`tour-${id}`} aria-pressed={active === id} onClick={() => choose(index)}>
              {label}
            </button>
          ))}
        </div>
        <div className={styles.mobileChapter} aria-live="polite">
          <div className={styles.mobileProgress}>
            <span>Step {arrival.activeIndex + 1} of {chapters.length}</span>
            <div className={styles.mobileDots} role="group" aria-label="Sample steps">
              {chapters.map(({ id, label }, index) => (
                <button
                  type="button"
                  key={id}
                  className={styles.mobileDot}
                  aria-label={`Show ${label} sample`}
                  aria-controls={`tour-${id}`}
                  aria-current={arrival.activeIndex === index ? 'step' : undefined}
                  onClick={() => choose(index)}
                ><span /></button>
              ))}
            </div>
          </div>
          <div key={active} className={styles.mobileChapterCopy}>
            <h3 className={styles.mobileChapterTitle}>{chapters[arrival.activeIndex].title}</h3>
            <p>{chapters[arrival.activeIndex].body}</p>
          </div>
        </div>
        <div
          className={styles.stage}
          ref={stage}
          data-tour-stage
          onPointerDown={startSwipe}
          onPointerUp={finishSwipe}
          onPointerCancel={() => { swipeStart.current = null; }}
        >
          <div className={`${styles.panel} ${styles.design}`} id="tour-design" hidden={active !== 'design'}>
            <div className={styles.art} aria-hidden="true">
              <InvitationCard inv={{ designSlug: design.designSlug, card: { ...design.card, drift: null } }} />
            </div>
            <div className={styles.swatches} role="group" aria-label="Card design">
              <p className="guide-panel-label">Try a design</p>
              <button type="button" aria-pressed={!alternateDesign} onClick={() => setAlternateDesign(false)}>Gilded Arch</button>
              <button type="button" aria-pressed={alternateDesign} onClick={() => setAlternateDesign(true)}>Ivory Vow</button>
            </div>
          </div>
          <div className={`${styles.panel} ${styles.guest}`} id="tour-reply" hidden={active !== 'reply'}>
            <GuestView inv={sample} viewer={viewer} embeddedSample preserveSampleScroll={arrival.enabled} sampleReply={<SampleReply onReply={setReply} preserveScroll={arrival.enabled} />} />
          </div>
          <div className={`${styles.panel} ${styles.host}`} id="tour-list" hidden={active !== 'list'}>
            <div className={styles.roster}>
              <p className="guide-panel-label" id="guide-rsvp-label">Example guest list</p>
              <p className={styles.eventName}>{sample.event.title}</p>
              <ul aria-labelledby="guide-rsvp-label">
                {guests.map(({ name, status, detail }) => (
                  <li key={name}>
                    <span>{name}</span>
                    <span className={styles.replyStatus}>
                      <span className={`guide-status is-${status}`}>{statuses[status]}</span>
                      {detail ? <span className="muted small">{detail}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="guide-panel-note">Guest 02 reflects the reply you try here.</p>
            </div>
          </div>
        </div>
        <div className={styles.foot}>
          <p>Demo data only. Nothing is sent or saved.</p>
          <Link href="/sample">Open full sample <GatherlyIcon name="external" size={16} /></Link>
        </div>
      </div>
    </div>
  );
}
