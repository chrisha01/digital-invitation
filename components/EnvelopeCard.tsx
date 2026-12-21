'use client';

import { Suspense, useId, type CSSProperties, type ReactNode } from 'react';
import { normalizeHex, readableOn, shade, withAlpha } from '@/lib/color';
import { resolveEnvelope } from '@/lib/designs';
import type { Envelope, FlapShape } from '@/lib/types';
import { getEnvelopeTemplate, getEnvelopeTemplateClass } from '@/components/envelopes/templates/registry';
import { envelopeAnimation } from '@/lib/envelope-animations';
import styles from './EnvelopeForms.module.css';
import premiumStyles from './envelopes/templates/EnvelopeTemplates.module.css';
import signatureStyles from './envelopes/templates/SignatureEnvelopeTemplates.module.css';
import ImmersiveScene from './immersive/ImmersiveScene';
import { isImmersiveId } from './immersive/scene-types';

/** Soft crease shadows along each flap silhouette, in a 100×100 envelope box. */
const FOLD_PATHS: Record<FlapShape, string> = {
  pointed: 'M0 1 L50 64 M100 1 L50 64',
  rounded: 'M0 1 L46 58 Q50 61.5 54 58 L100 1',
  flat: 'M0 48 L50 56 L100 48',
};

function linerStyle(env: Envelope): CSSProperties {
  const a = normalizeHex(env.linerColor);
  const b = normalizeHex(env.linerColor2);
  const base: CSSProperties = { background: a };
  switch (env.linerPattern) {
    case 'stripe':
      return {
        ...base,
        backgroundImage: `repeating-linear-gradient(45deg, ${a} 0 14px, ${b} 14px 22px)`,
      };
    case 'dots':
      return {
        ...base,
        backgroundImage: `radial-gradient(${b} 2px, transparent 2.4px)`,
        backgroundSize: '18px 18px',
      };
    case 'scallop':
      return {
        ...base,
        backgroundColor: b,
        backgroundImage: `radial-gradient(circle at 50% 0, ${a} 0 12px, transparent 12.5px), radial-gradient(circle at 0 50%, ${a} 0 12px, transparent 12.5px), radial-gradient(circle at 100% 50%, ${a} 0 12px, transparent 12.5px)`,
        backgroundSize: '28px 28px',
      };
    case 'bloom':
      return {
        ...base,
        backgroundImage: `radial-gradient(circle at 30% 30%, ${b} 3px, transparent 3.5px), radial-gradient(circle at 70% 70%, ${b} 2px, transparent 2.5px), repeating-linear-gradient(115deg, transparent 0 22px, ${withAlpha(b, 0.18)} 22px 23px)`,
        backgroundSize: '54px 54px, 38px 38px, auto',
      };
    case 'herringbone':
      return { ...base, backgroundImage: `repeating-linear-gradient(135deg, transparent 0 9px, ${b} 9px 11px, transparent 11px 19px), repeating-linear-gradient(45deg, transparent 0 9px, ${withAlpha(b, 0.55)} 9px 11px, transparent 11px 19px)`, backgroundSize: '28px 28px' };
    case 'gingham':
      return { ...base, backgroundImage: `repeating-linear-gradient(0deg, transparent 0 12px, ${withAlpha(b, 0.38)} 12px 24px), repeating-linear-gradient(90deg, transparent 0 12px, ${withAlpha(b, 0.38)} 12px 24px)` };
    case 'stars':
      return { ...base, backgroundImage: `radial-gradient(${b} 1.4px, transparent 1.8px), radial-gradient(${withAlpha(b, 0.7)} 1px, transparent 1.4px)`, backgroundSize: '25px 25px, 39px 39px', backgroundPosition: '0 0, 12px 15px' };
    case 'vine':
      return { ...base, backgroundImage: `radial-gradient(ellipse at 50% 50%, transparent 0 5px, ${withAlpha(b, 0.82)} 5.5px 6.5px, transparent 7px), repeating-linear-gradient(55deg, transparent 0 17px, ${withAlpha(b, 0.5)} 18px 19px, transparent 20px 36px)`, backgroundSize: '34px 34px, 36px 36px' };
    case 'waves':
      return { ...base, backgroundImage: `repeating-radial-gradient(ellipse at 0 50%, transparent 0 8px, ${withAlpha(b, 0.65)} 9px 10px, transparent 11px 19px)`, backgroundSize: '42px 42px' };
    case 'marble':
      return { ...base, backgroundImage: `radial-gradient(ellipse at 20% 25%, ${withAlpha(b, 0.48)}, transparent 55%), radial-gradient(ellipse at 80% 70%, ${withAlpha(b, 0.4)}, transparent 52%), repeating-linear-gradient(145deg, transparent 0 18px, ${withAlpha(b, 0.28)} 19px, transparent 21px 38px)` };
    case 'solid':
    case 'none':
    default:
      return base;
  }
}

function StampArt({ id, color }: { id: string; color: string }) {
  return (
    <svg viewBox="0 0 40 48" width="100%" height="100%" aria-hidden>
      <rect x="0" y="0" width="40" height="48" fill="#fffdf8" />
      <g fill="none" stroke={color} strokeWidth="1.1">
        {id === 'arch' && (
          <>
            <path d="M12 36V22a8 8 0 0 1 16 0v14" />
            <path d="M8 39h24" />
          </>
        )}
        {id === 'bloom' && (
          <>
            <path d="M20 36c0-8 0-14 0-20" />
            <circle cx="20" cy="13" r="5" />
            <path d="M20 21c-5 0-8-2-9-6 5-1 8 1 9 6z" />
            <path d="M20 25c5 0 8-2 9-6-5-1-8 1-9 6z" />
          </>
        )}
        {id === 'deco' && (
          <>
            <path d="M20 40V18" />
            <path d="M20 24l-9-8M20 24l9-8M20 30l-13-8M20 30l13-8" />
            <path d="M8 40h24" />
          </>
        )}
        {id === 'field' && (
          <>
            <path d="M8 32h24M8 27h24M8 22h24M8 17h24" />
            <path d="M20 10v28" opacity="0.4" />
          </>
        )}
        {id === 'balloon' && (
          <>
            <ellipse cx="20" cy="18" rx="8.5" ry="10.5" />
            <path d="M17 28h6l-3 3z" />
            <path d="M20 31c0 4 3 5 3 9" />
            <path d="M8 41h24" opacity="0.5" />
          </>
        )}
        {id === 'candle' && (
          <>
            <rect x="15" y="22" width="10" height="16" />
            <path d="M20 22v-4" />
            <ellipse cx="20" cy="14" rx="3.4" ry="5.2" />
            <path d="M8 41h24" opacity="0.5" />
          </>
        )}
        {id === 'star' && (
          <>
            <path d="M20 10l2.6 8.4L31 21l-8.4 2.6L20 32l-2.6-8.4L9 21l8.4-2.6z" />
            <circle cx="20" cy="21" r="1.6" fill={color} stroke="none" />
            <path d="M12 36h16" opacity="0.5" />
          </>
        )}
        {id === 'initial' && (
          <>
            <circle cx="20" cy="24" r="11" />
            <text
              x="20"
              y="29"
              textAnchor="middle"
              fontFamily="Georgia, serif"
              fontSize="14"
              fill={color}
              stroke="none"
            >
              A
            </text>
          </>
        )}
      </g>
    </svg>
  );
}

/** A small wax seal: either the host's initial pressed into wax, or a rosette. */
function Seal({ style, initial, showInitial }: { style: string; initial: string; showInitial: boolean }) {
  const ink = readableOn(style);
  if (style === 'monogram') {
    return (
      <svg viewBox="0 0 40 40" width="74%" height="74%" aria-hidden>
        {showInitial ? (
          <text
            x="20"
            y="28"
            textAnchor="middle"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontSize="24"
            fill={ink}
            opacity="0.92"
          >
            {initial}
          </text>
        ) : (
          <g fill="none" stroke={ink} strokeWidth="1" opacity="0.82">
            <circle cx="20" cy="20" r="10.5" />
            <circle cx="20" cy="20" r="6.5" />
            <path d="M20 11v18M11 20h18" />
          </g>
        )}
      </svg>
    );
  }
  if (style === 'floral') {
    return (
      <svg viewBox="0 0 40 40" width="78%" height="78%" aria-hidden>
        <g fill="none" stroke={ink} strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" opacity="0.86">
          <path d="M20 32V14m0 12c-5 0-8-2-9-7 5 0 8 2 9 7Zm0-5c5 0 8-2 9-7-5 0-8 2-9 7Z" />
          <circle cx="20" cy="10" r="3.2" /><path d="M20 5.3v1.2m-4-1 1 1m7-1-1 1" />
        </g>
      </svg>
    );
  }
  if (style === 'crest') {
    return (
      <svg viewBox="0 0 40 40" width="78%" height="78%" aria-hidden>
        <path d="M8 8h24v12c0 7-5.1 11-12 14-6.9-3-12-7-12-14V8Z" fill="none" stroke={ink} strokeWidth="1.25" opacity="0.85" />
        <path d="m20 12 1.7 4.2 4.5.3-3.5 2.9 1.1 4.4-3.8-2.4-3.8 2.4 1.1-4.4-3.5-2.9 4.5-.3L20 12Z" fill={ink} opacity="0.75" />
        {showInitial ? <text x="20" y="31" textAnchor="middle" fontFamily="Georgia, serif" fontSize="6" fill={ink}>{initial}</text> : null}
      </svg>
    );
  }
  if (style === 'heart' || style === 'star') {
    return (
      <svg viewBox="0 0 40 40" width="78%" height="78%" aria-hidden>
        {style === 'heart' ? <path d="M20 31 8.8 20.5C2 13.6 12.5 5.4 20 13.1c7.5-7.7 18-0.5 11.2 7.4L20 31Z" fill="none" stroke={ink} strokeWidth="1.7" strokeLinejoin="round" /> : <path d="m20 5 3.7 10.6L35 20l-11.3 3.9L20 35l-3.7-11.1L5 20l11.3-4.4L20 5Z" fill="none" stroke={ink} strokeWidth="1.4" strokeLinejoin="round" />}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" width="78%" height="78%" aria-hidden className="seal-rosette">
      <circle cx="20" cy="20" r="15.5" fill="none" stroke={ink} strokeWidth="0.9" opacity="0.45" />
      <g fill={ink} opacity="0.72">
        {Array.from({ length: 8 }, (_, i) => {
          const angle = (i * Math.PI) / 4 - Math.PI / 2;
          // Rounded, so the server and browser agree to the digit and hydration is clean.
          const x = Math.round((20 + Math.cos(angle) * 9.5) * 100) / 100;
          const y = Math.round((20 + Math.sin(angle) * 9.5) * 100) / 100;
          return <ellipse key={i} cx={x} cy={y} rx="3.1" ry="1.9" transform={`rotate(${(i * 45)} ${x} ${y})`} />;
        })}
      </g>
      <circle cx="20" cy="20" r="3" fill={ink} opacity="0.9" />
    </svg>
  );
}

/** Faint postal cancellation beside the stamp. */
function Postmark({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 120 60" aria-hidden className="env-postmark">
      <g fill="none" stroke={color} strokeWidth="1.6" opacity="0.55">
        <circle cx="26" cy="30" r="20" />
        <circle cx="26" cy="30" r="14" opacity="0.6" />
        <path d="M52 22c14 4 30 4 46 0M52 30c14 4 30 4 46 0M52 38c14 4 30 4 46 0" opacity="0.45" />
      </g>
    </svg>
  );
}

type Props = {
  envelope: Envelope;
  /** Which design the envelope belongs to, so older envelopes inherit new details. */
  designSlug?: string;
  guestName?: string | null;
  showRecipientLabel?: boolean;
  /** Hide the recipient line in compact gallery thumbnails. */
  showRecipientName?: boolean;
  /** Printed into the wax seal — normally the host's name. */
  monogram?: string;
  open?: boolean;
  /** Card rendered inside the pocket, revealed by the open sequence. */
  peek?: ReactNode;
  /** Slide the peek card up and out of the envelope. */
  peeking?: boolean;
  className?: string;
  onClick?: () => void;
};

export default function EnvelopeCard({
  envelope,
  designSlug,
  guestName,
  showRecipientLabel = true,
  showRecipientName = true,
  monogram,
  open = false,
  peek,
  peeking = false,
  className = '',
  onClick,
}: Props) {
  const foldFilterId = `env-fold-${useId().replaceAll(':', '')}`;
  const env = resolveEnvelope(envelope, designSlug);
  const TemplateLayers = getEnvelopeTemplate(env.templateId);
  const templateClass = getEnvelopeTemplateClass(env.templateId);
  const templateMotion = TemplateLayers ? envelopeAnimation(env.openAnimation) : null;
  const templateMotionStyle: CSSProperties | undefined = templateMotion ? {
    '--env-flap-ms': `${templateMotion.flapMs}ms`,
    '--env-flap-delay': `${templateMotion.flapDelayMs ?? 0}ms`,
    '--env-card-ms': `${templateMotion.doneAt - templateMotion.peekAt}ms`,
    '--env-panel-ms': `${templateMotion.panelMs ?? 0}ms`,
    '--env-panel-delay': `${templateMotion.panelDelayMs ?? 0}ms`,
    '--env-pocket-ms': `${templateMotion.pocketMs ?? 0}ms`,
    '--env-pocket-delay': `${templateMotion.pocketDelayMs ?? 0}ms`,
  } as CSSProperties : undefined;
  const form = env.form ?? 'classic';
  const base = normalizeHex(env.color);
  const nameColor = readableOn(base);
  const name = guestName?.trim() ? guestName.trim() : 'Guest name';
  const initial = (monogram ?? '').trim().charAt(0).toUpperCase() || 'E';
  const showSealInitial = env.showSealInitial !== false;
  // On dark stock a dark crease disappears; folds catch the light instead.
  const crease = readableOn(base) === '#1a1a1a' ? withAlpha('#2a1d0c', 0.4) : withAlpha('#ffffff', 0.3);

  if (isImmersiveId(env.templateId)) {
    return <div className={`env ${className}`} style={{ aspectRatio: '400 / 470' }} onClick={onClick}>
      <ImmersiveScene kind={env.templateId} envelope={env}
        recipient={guestName} monogram={monogram} showRecipient={showRecipientName} card={peek}
        phase={open ? 'opened' : 'idle'} />
    </div>;
  }

  return (
    <div
      className={`env ${styles.envelopeRoot} ${templateClass ? premiumStyles[templateClass] ?? signatureStyles[templateClass] ?? '' : ''} ${open ? 'is-open' : ''} ${className}`}
      data-flap={env.flap}
      data-form={form}
      data-template={env.templateId ?? undefined}
      data-texture={env.texture}
      data-animation={env.openAnimation}
      style={templateMotionStyle}
      onClick={onClick}
    >
      <div className="env-body" style={{ background: base }}>
        {TemplateLayers ? <Suspense fallback={null}><TemplateLayers envelope={env} initial={initial} /></Suspense> : <>
        <div className="env-liner" style={linerStyle(env)} />

        {form === 'gatefold' ? (
          <>
            <div
              className={`${styles.gatefoldDoor} ${styles.gatefoldLeft}`}
              style={{ background: `linear-gradient(105deg, ${shade(base, 0.04)}, ${base} 75%, ${shade(base, -0.04)})` }}
            />
            <div
              className={`${styles.gatefoldDoor} ${styles.gatefoldRight}`}
              style={{ background: `linear-gradient(255deg, ${shade(base, 0.04)}, ${base} 75%, ${shade(base, -0.04)})` }}
            />
          </>
        ) : form === 'folio' ? (
          <div
            className={styles.folioCover}
            style={{ background: `linear-gradient(100deg, ${shade(base, -0.035)}, ${base} 18%, ${shade(base, 0.035)} 19%, ${base} 22%, ${shade(base, -0.02)})` }}
          />
        ) : form === 'slipcase' ? (
          <div
            className={styles.slipcaseSleeve}
            style={{ background: `linear-gradient(165deg, ${shade(base, 0.06)}, ${base} 60%, ${shade(base, -0.06)})` }}
          />
        ) : (
          <>
            <div
              className="env-pocket"
              style={{ background: `linear-gradient(184deg, ${shade(base, 0.035)}, ${base} 34%, ${shade(base, -0.025)})` }}
            />

            {form !== 'belly-band' ? (
              <svg className="env-fold" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                <defs>
                  <filter id={foldFilterId} x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="0.7" />
                  </filter>
                </defs>
                <path
                  d={form === 'square' ? 'M0 1 L50 35 M100 1 L50 35' : FOLD_PATHS[env.flap]}
                  fill="none"
                  stroke={crease}
                  strokeWidth="1.1"
                  filter={`url(#${foldFilterId})`}
                />
              </svg>
            ) : null}

            {form !== 'belly-band' ? (
              <div
                className="env-flap"
                style={{
                  background: `linear-gradient(158deg, ${shade(base, 0.07)}, ${base} 62%, ${shade(base, -0.02)})`,
                }}
              >
                <div className="env-flap-back" style={linerStyle(env)} />
              </div>
            ) : null}
          </>
        )}

        {form === 'belly-band' ? (
          <div
            className={styles.bellyBand}
            style={{
              background: `linear-gradient(100deg, ${shade(env.linerColor, -0.025)}, ${normalizeHex(env.linerColor)} 48%, ${shade(env.linerColor, -0.045)})`,
              borderColor: withAlpha(env.sealColor, 0.32),
            }}
          >
            <span className={styles.bellyBandLabel}>A note for you</span>
            {env.seal !== 'none' ? (
              <span
                className={styles.bellyBandSeal}
                style={{
                  background: `radial-gradient(90% 90% at 32% 24%, ${shade(env.sealColor, 0.22)}, ${normalizeHex(env.sealColor)} 58%, ${shade(env.sealColor, -0.16)})`,
                  color: readableOn(env.sealColor),
                }}
              >
                <Seal style={env.seal} initial={initial} showInitial={showSealInitial} />
              </span>
            ) : null}
          </div>
        ) : null}

        {form === 'ribbon-wrap' ? (
          <div className={styles.ribbonWrap} aria-hidden="true">
            <span className={styles.ribbonVertical} style={{ background: `linear-gradient(90deg, ${shade(env.linerColor, -0.09)}, ${normalizeHex(env.linerColor)} 48%, ${shade(env.linerColor, -0.06)})` }} />
            <span className={styles.ribbonHorizontal} style={{ background: `linear-gradient(180deg, ${shade(env.linerColor, -0.08)}, ${normalizeHex(env.linerColor)} 46%, ${shade(env.linerColor, -0.1)})` }} />
            <span className={`${styles.ribbonLoop} ${styles.ribbonLoopLeft}`} style={{ borderColor: env.sealColor }} />
            <span className={`${styles.ribbonLoop} ${styles.ribbonLoopRight}`} style={{ borderColor: env.sealColor }} />
            <span className={styles.ribbonKnot} style={{ background: `radial-gradient(circle at 35% 25%, ${shade(env.sealColor, 0.18)}, ${normalizeHex(env.sealColor)} 70%)` }} />
            <span className={`${styles.ribbonTail} ${styles.ribbonTailLeft}`} style={{ background: `linear-gradient(90deg, ${shade(env.linerColor, -0.08)}, ${normalizeHex(env.linerColor)})` }} />
            <span className={`${styles.ribbonTail} ${styles.ribbonTailRight}`} style={{ background: `linear-gradient(90deg, ${normalizeHex(env.linerColor)}, ${shade(env.linerColor, -0.08)})` }} />
          </div>
        ) : null}
        </>}

        {showRecipientName ? (
          <div className="env-address" style={{ color: nameColor }}>
            {showRecipientLabel ? <span className="env-for">For</span> : null}
            <span className="env-name" style={{ fontFamily: env.font }}>
              {name}
            </span>
          </div>
        ) : null}

        <Postmark color={withAlpha(nameColor, 0.5)} />

        <div className="env-stamp">
          <StampArt id={env.stamp} color={env.stampColor} />
        </div>

        {env.returnAddress ? (
          <div className="env-return" style={{ color: withAlpha(nameColor, 0.75) }}>
            {env.returnAddress}
          </div>
        ) : null}

        {!TemplateLayers && form !== 'belly-band' && form !== 'ribbon-wrap' && env.seal !== 'none' ? (
          <div
            className={`env-seal is-${env.seal}`}
            style={{
              background: `radial-gradient(90% 90% at 32% 24%, ${shade(env.sealColor, 0.22)}, ${normalizeHex(env.sealColor)} 58%, ${shade(env.sealColor, -0.16)})`,
              boxShadow: `0 3px 6px -2px rgba(0, 0, 0, 0.45), inset 0 1px 2px ${withAlpha('#ffffff', 0.4)}, inset 0 -2px 4px ${withAlpha('#000000', 0.22)}`,
              color: readableOn(env.sealColor),
            }}
          >
            <Seal style={env.seal} initial={initial} showInitial={showSealInitial} />
          </div>
        ) : null}

        <div className="env-paper" aria-hidden />
      </div>

      {peek ? (
        <div className={`env-peek${peeking ? ' is-out' : ''}`} aria-hidden>
          {peek}
        </div>
      ) : null}
    </div>
  );
}
