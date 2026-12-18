'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { authPageHref, checkoutDestination } from '@/lib/auth-destination';
import { PLANS } from '@/lib/plans';
import {
  PLAN_CAPS,
  PLAN_LABELS,
  planPrice,
  PLAN_TEXT_ALLOWANCE,
  guestsOnPlan,
  type PlanKey,
} from '@/lib/plan-caps';

type OfferReason = 'guests' | 'invitations' | 'seating' | 'texting' | 'moments' | 'eventPages';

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
  /** Optional rich content inside the upgrade trigger. */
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
  const [selected, setSelected] = useState<PlanKey | null>(null);
  const groupId = useId();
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
        if (!busy) setShow(false);
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([type="radio"]):not([disabled]), input[type="radio"]:checked:not([disabled])',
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
  }, [show, busy]);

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
      panelRef.current?.querySelector<HTMLElement>('input:checked')?.focus();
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
      onClick={() => { if (!busy) setShow(false); }}
    >
      <div className={`m-upgrade-panel${showPlanDetails ? ' m-upgrade-panel-details' : ''}`} ref={panelRef} onClick={(e) => e.stopPropagation()}>
        <div className="m-upgrade-head">
          <h3>{title}</h3>
          <button type="button" className="m-upgrade-close" onClick={() => setShow(false)} disabled={!!busy} aria-label="Close">
            ×
          </button>
        </div>

        {reason ? (
          <p className="m-upgrade-reason">
            {reason === 'guests'
              ? `The ${PLAN_LABELS[plan]} plan holds up to ${room} guests on each invitation. ` +
                  (unlimited ? `${PLAN_LABELS[unlimited]} has no guest limit.` : 'A larger plan holds more.')
              : reason === 'seating'
                ? `The ${PLAN_LABELS[plan]} plan lists guests; seating plans start on Letter. A larger plan seats every party.`
                : reason === 'texting'
                  ? `The ${PLAN_LABELS[plan]} plan sends by email only. Text messages start on Letter, with ${PLAN_TEXT_ALLOWANCE.letter} a month; Suite includes ${PLAN_TEXT_ALLOWANCE.suite}.`
                  : reason === 'eventPages'
                    ? 'Event Pages let you publish a public or private page with schedules, venue details and updates. They’re included with Letter and Suite.'
                  : reason === 'moments'
                    ? 'Gatherly Moments gives guests a shared event camera and private album. It’s included with Suite.'
                    : 'A larger plan holds more invitations at a time.'}
          </p>
        ) : null}

        {!checkoutAvailable ? (
          <p className="price-unavailable muted small">Paid checkout is currently unavailable. You can still review the one-time prices below.</p>
        ) : null}

        <fieldset className="m-upgrade-choices" disabled={!!busy}>
          <legend className="sr-only">Select a plan</legend>
          <ul className="m-plan-options">
          {plans.map((plan) => {
            const details = PLANS.find((candidate) => candidate.key === plan);
            return (
              <li key={plan} className="m-upgrade-choice-item">
                <label className={`m-upgrade-choice${selected === plan ? ' is-selected' : ''}`}>
                  <input type="radio" name={groupId} value={plan} checked={selected === plan}
                    onChange={() => setSelected(plan)} />
                  <span className="m-upgrade-choice-copy">
                  <span className="m-upgrade-choice-top">
                    <span className="m-plan-name">{PLAN_LABELS[plan]} plan</span>
                    <span className="m-upgrade-choice-price">{planPrice(plan)}</span>
                  </span>
                  <span className="m-meta">
                    {PLAN_CAPS[plan]} invitations at a time · {guestsLine(plan)}
                  </span>
                  {plan === 'letter' && <span className="m-upgrade-choice-extra">Includes seating plans and Event Pages</span>}
                  {plan === 'suite' && <span className="m-upgrade-choice-extra">Includes Event Pages and Gatherly Moments</span>}
                {showPlanDetails && details ? (
                  <>
                    <span className="m-plan-description">{details.blurb}</span>
                    <span className="m-upgrade-features">
                      {details.features
                        .filter((feature) => !feature.includes('(currently unavailable)'))
                        .map((feature) => <span key={feature}>{feature}</span>)}
                    </span>
                  </>
                ) : null}
                  </span>
                </label>
              </li>
            );
          })}
          </ul>
        </fieldset>

        <div className="m-upgrade-footer">
          <p>One-time payment. No renewal.</p>
          <button type="button" className="btn btn-primary m-upgrade-pay"
            disabled={!selected || !!busy || !checkoutAvailable}
            onClick={() => { if (selected) void buy(selected); }}>
            {busy ? 'Opening checkout…' : !checkoutAvailable ? 'Checkout unavailable' :
              selected ? (signedIn ? `Continue to payment · ${planPrice(selected)}` : 'Sign in to continue') : 'Select a plan'}
          </button>
        </div>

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
        onClick={() => { setSelected(plans[0] ?? null); setError(null); setShow(true); }}
        aria-haspopup="dialog"
        aria-expanded={show}
        aria-label={typeof label === 'string' ? label : undefined}
      >
        {children ?? label ??
          (reason === 'guests'
            ? 'Invite more guests'
            : reason === 'seating'
              ? 'Seating plan'
              : 'See plans')}
      </button>

      {show ? createPortal(dialog, document.body) : null}
    </>
  );
}
