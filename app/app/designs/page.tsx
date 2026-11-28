import DesignFonts from '@/components/DesignFonts';
import InvitationCard from '@/components/InvitationCard';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import PlanBadge from '@/components/PlanBadge';
import StartInvitation from '@/components/app/StartInvitation';
import { requireUser } from '@/lib/auth';
import { checkoutConfigured } from '@/lib/billing';
import { buildInvitation } from '@/lib/defaults';
import { DESIGNS } from '@/lib/designs';
import { designAllowed, designsOnPlan, paidPlansAbove, PLAN_LABELS, planKey } from '@/lib/plan-caps';

export const dynamic = 'force-dynamic';

/** Where each design sits in the catalogue; the plan gate counts positions. */
const DESIGN_INDEX = new Map(DESIGNS.map((design, index) => [design.slug, index]));

export default async function AppDesignsPage() {
  const user = await requireUser('/app/designs');
  const plan = planKey(user.plan);
  const categories = [...new Set(DESIGNS.map((design) => design.category))];
  const upgrades = paidPlansAbove(plan);
  /** Position in the catalogue, which is what the plan gate counts. */
  const indexOf = (slug: string) => DESIGN_INDEX.get(slug) ?? -1;
  const locked = DESIGNS.filter((design) => !designAllowed(plan, indexOf(design.slug)));

  return (
    <main className="m-page">
      <DesignFonts />
      <header className="m-head">
        <h1 className="m-title">Designs</h1>
        <p className="m-sub">Pick a starting point. Words stay yours; the rest is restyled.</p>
      </header>

      {locked.length > 0 && checkoutConfigured() && upgrades.length ? (
        <p className="m-sub">
          The {PLAN_LABELS[plan]} plan opens {designsOnPlan(plan)} of these designs.{' '}
          <PlanUpgrade plans={upgrades} reason="designs" />
        </p>
      ) : null}

      {/* The badge keeps the plan's name for a screen reader and a hover, but a
          phone shows neither, so the mark is spelled out once above the grid. */}
      {locked.length ? (
        <p className="m-meta">◆ marks a design that opens on a larger plan.</p>
      ) : null}

      {categories.length === 0 ? (
        <p className="filter-empty">No designs are available right now. Try again shortly.</p>
      ) : null}

      {categories.map((category) => (
        <section key={category} className="m-group">
          <h2 className="m-group-title">{category}</h2>
          <div className="m-designs">
            {DESIGNS.filter((design) => design.category === category).map((design) => {
              const allowed = designAllowed(plan, indexOf(design.slug));
              const card = (
                <>
                  <span className="m-design-card" aria-hidden>
                    <InvitationCard inv={buildInvitation(design.slug)} />
                  </span>
                  <span className="m-design-name">{design.name}</span>
                  {/* A corner tag, so the plan badge cannot wrap the caption
                      and leave one card's row taller than its neighbour's. */}
                  {allowed ? null : <PlanBadge />}
                </>
              );

              // The same rule the create route applies, so a locked card is one
              // the server would refuse rather than a label on a working button.
              if (!allowed) {
                return (
                  <div key={design.slug} className="m-design is-locked" aria-disabled="true">
                    {card}
                  </div>
                );
              }

              return (
                <StartInvitation
                  key={design.slug}
                  design={design.slug}
                  className="m-design"
                  busyLabel="Starting…"
                >
                  {card}
                </StartInvitation>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
