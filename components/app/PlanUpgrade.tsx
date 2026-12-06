'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { authPageHref, checkoutDestination } from '@/lib/auth-destination';
import { PLANS } from '@/lib/plans';
import {
  NOTE_DESIGN_LIMIT,
  PLAN_CAPS,
  PLAN_LABELS,
  PLAN_PRICES,
  PLAN_TEXT_ALLOWANCE,
  guestsOnPlan,
  money,
  type PlanKey,
} from '@/lib/plan-caps';

type OfferReason = 'designs' | 'guests' | 'invitations' | 'seating' | 'texting' | 'moments';

/** Suite has no guest ceiling, so it is described as such rather than with a number. */
function guestsLine(plan: PlanKey): string {
  const limit = guestsOnPlan(plan);
  return Number.isFinite(limit) ? `up to ${limit} guests` : 'no guest limit';
}

export default function PlanUpgrade({
  plans,
  reason,
  plan = 'note',
  label,
  children,
  signedIn = true,
  checkoutAvailable = true,
  className = 'm-upgrade-trigger',
  title = 'Choose a larger plan',
  showPlanDetails = false,
}: {
  plans: PlanKey[];
  reason?: OfferReason;
  /** The plan already held, so a guest reason quotes that plan's own number. */
  plan?: PlanKey;
  /** What the trigger says; the reason supplies the usual words. */
  label?: ReactNode;
  /** Optional rich trigger content, such as a locked design card. */
  children?: ReactNode;
  /** Anonymous visitors are sent through sign-in before checkout. */
  signedIn?: boolean;
  /** Keep offers visible while clearly disabling checkout when it is offline. */
  checkoutAvailable?: boolean;
  /** The trigger's shape: a quiet inline trigger by default, a button on a toolbar. */
  className?: string;
  /** The dialog heading, when a more specific offer needs one. */
  title?: string;
  /** Show the selected plan's price and included features in the dialog. */
  showPlanDetails?: boolean;
}) {
  const room = guestsOnPlan(plan);
  const unlimited = plans.find((candidate) => !Number.isFinite(guestsOnPlan(candidate)));
  const [busy, setBusy] = useState<PlanKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  // Escape closes and Tab stays inside the panel. Bound only while the dialog is
  // open: before that there is nothing to trap and no element to fall back to.
  useEffect(() => {
    if (!show) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShow(false);
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [show]);

  // The page behind the dialog holds still while it is open, and closing puts
  // the reader back on the trigger they came from rather than at the top.
  useEffect(() => {
    if (!show) return;
    const opener = triggerRef.current;
    const { overflow, paddingRight } = document.body.style;
    // A hidden scrollbar would otherwise shift the page sideways.
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
    return () => {
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      opener?.focus();
    };
  }, [show]);

  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(() => {
      overlayRef.current?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [show]);

  async function buy(plan: PlanKey) {
    if (busy) return;
    if (plan === 'note') return;
    if (!checkoutAvailable) return;
    if (!signedIn) {
      window.location.assign(authPageHref('/signin', checkoutDestination(plan)));
      return;
    }
    setBusy(plan);
    setError(null);
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const body = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!response.ok || !body?.url) throw new Error(body?.error ?? 'Checkout could not start.');
      window.location.assign(body.url);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Checkout could not start.');
      setBusy(null);
    }
  }

  // The trigger sits inline in a sentence, so the dialog itself cannot be its
  // sibling: a block inside a <p> is invalid markup and browsers hoist it out,
  // away from the copy that explains it. It is portalled to the body instead.
  const dialog = (
    <div
      ref={overlayRef}
      className="m-upgrade-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      onClick={() => setShow(false)}
    >
      <div className={`m-upgrade-panel${showPlanDetails ? ' m-upgrade-panel-details' : ''}`} ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <div className="m-upgrade-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={() => setShow(false)} aria-label="Close">
            ×
          </button>
        </div>

        {reason ? (
          <p className="m-upgrade-reason">
            {reason === 'designs'
              ? `The Note plan lets you choose from ${NOTE_DESIGN_LIMIT} designs. A larger plan opens all of them.`
              : reason === 'guests'
                ? `The ${PLAN_LABELS[plan]} plan holds up to ${room} guests on each invitation. ` +
                  (unlimited ? `${PLAN_LABELS[unlimited]} has no guest limit.` : 'A larger plan holds more.')
                : reason === 'seating'
                  ? `The ${PLAN_LABELS[plan]} plan lists guests; seating plans start on Letter. A larger plan seats every party.`
                  : reason === 'texting'
                    ? `The ${PLAN_LABELS[plan]} plan sends by email only. Text messages start on Letter, with ${PLAN_TEXT_ALLOWANCE.letter} a month; Suite includes ${PLAN_TEXT_ALLOWANCE.suite}.`
                    : reason === 'moments'
                      ? 'Gatherly Moments gives guests a shared event camera and private album. It’s included with Suite.'
                      : 'A larger plan holds more invitations at a time.'}
          </p>
        ) : null}

        {!checkoutAvailable ? (
          <p className="price-unavailable muted small">Paid checkout is currently unavailable. You can still review the one-time prices below.</p>
        ) : null}

        <ul className="m-plan-options">
          {plans.map((plan) => {
            const details = PLANS.find((candidate) => candidate.key === plan);
            return (
              <li key={plan} className={`m-plan-option${showPlanDetails ? ' m-plan-option-expanded' : ''}`}>
                <span className="m-plan-copy">
                  <span className="m-plan-name">{PLAN_LABELS[plan]} plan</span>
                  <span className="m-meta">
                    {PLAN_CAPS[plan]} invitations at a time · {guestsLine(plan)} · every design · paid once
                  </span>
                </span>
                {showPlanDetails && details ? (
                  <>
                    <p className="m-plan-description">{details.blurb}</p>
                    <ul className="m-upgrade-features">
                      {details.features
                        .filter((feature) => !feature.includes('(currently unavailable)'))
                        .map((feature) => <li key={feature}>{feature}</li>)}
                    </ul>
                  </>
                ) : null}
                <div className="m-plan-action">
                  {showPlanDetails ? (
                    <span className="m-plan-price">{money(PLAN_PRICES[plan])} <span>· one-time</span></span>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-primary btn-small"
                    onClick={() => void buy(plan)}
                    disabled={busy !== null || !checkoutAvailable}
                  >
                    {!checkoutAvailable
                      ? 'Unavailable'
                      : busy === plan
                        ? 'Opening…'
                        : signedIn
                          ? `Pay ${money(PLAN_PRICES[plan])}`
                          : `Sign in · ${money(PLAN_PRICES[plan])}`}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>

        {error ? (
          <span className="form-error" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={className}
        onClick={() => setShow(true)}
        aria-haspopup="dialog"
        aria-expanded={show}
        aria-label={typeof label === 'string' ? label : undefined}
      >
        {children ?? label ??
          (reason === 'designs'
            ? 'See all designs'
            : reason === 'guests'
              ? 'Invite more guests'
              : reason === 'seating'
                ? 'Seating plan'
                : 'See plans')}
      </button>

      {show ? createPortal(dialog, document.body) : null}
    </>
  );
}
