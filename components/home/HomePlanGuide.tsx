import { eventPagesAllowed, guestsOnPlan, momentsAllowed, seatingAllowed } from '@/lib/plan-caps';
import { PLANS } from '@/lib/plans';
import styles from './HomePlanGuide.module.css';

/** An optional comparison keeps the free invitation path prominent. */
export default function HomePlanGuide() {
  const free = PLANS[0];
  return (
    <section className={styles.section} id="plans" aria-labelledby="home-plans-title">
      <div className={styles.intro}>
        <div>
          <p className={styles.eyebrow}>Plans</p>
          <h2 id="home-plans-title">Free to start</h2>
        </div>
        <p>Note includes {free.cap} invitation at a time and up to {guestsOnPlan(free.key)} guests. Every design is included.</p>
      </div>
      <div className={styles.priceSummary}>
        <span>Need more room or tools?</span>
        {PLANS.filter(plan => plan.key !== 'note').map(plan => (
          <strong key={plan.key}>{plan.name} · {plan.amount}</strong>
        ))}
        <span>One-time prices in Philippine pesos per account.</span>
      </div>
      <details className={styles.details}>
        <summary>
          <span>Compare plans</span>
          <span className={styles.indicator} aria-hidden="true" />
        </summary>
        <div className={styles.plans}>
          {PLANS.map(plan => {
            const guests = guestsOnPlan(plan.key);
            return (
              <article className={styles.plan} key={plan.key}>
                <div className={styles.planHeading}>
                  <h3>{plan.name}</h3>
                  <span className={styles.price}>{plan.key === 'note' ? 'Free' : plan.amount}</span>
                </div>
                <p className={styles.cadence}>{plan.key === 'note' ? 'No payment required' : 'One-time account purchase'}</p>
                <ul>
                  <li>{plan.cap} {plan.cap === 1 ? 'invitation' : 'invitations'} at a time</li>
                  <li>{Number.isFinite(guests) ? `Up to ${guests} guests per invitation` : 'No guest limit'}</li>
                  <li>All invitation designs</li>
                  {eventPagesAllowed(plan.key) && <li>Event Pages</li>}
                  {seatingAllowed(plan.key) && <li>Seating plans</li>}
                  {momentsAllowed(plan.key) && <li>Gatherly Moments</li>}
                </ul>
              </article>
            );
          })}
        </div>
      </details>
    </section>
  );
}
