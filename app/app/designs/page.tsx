import Link from 'next/link';
import DesignFonts from '@/components/DesignFonts';
import DesignGallery from '@/components/app/DesignGallery';
import PlanUpgrade from '@/components/app/PlanUpgrade';
import { requireUser } from '@/lib/auth';
import { checkoutConfigured } from '@/lib/billing';
import { sampleLayers } from '@/lib/defaults';
import { defaultCard, DESIGNS } from '@/lib/designs';
import { designAllowed, paidPlansAbove, PLAN_LABELS, planKey } from '@/lib/plan-caps';

export const dynamic = 'force-dynamic';

const AVAILABLE_DESIGNS = '/app/designs';
const ALL_DESIGNS = '/app/designs?view=all';

export default async function AppDesignsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const showAll = (await searchParams).view === 'all';
  const user = await requireUser(showAll ? ALL_DESIGNS : AVAILABLE_DESIGNS);
  const plan = planKey(user.plan);
  // The create API gates by the original catalogue position, before grouping or filtering.
  const catalogue = DESIGNS.map((design, index) => ({ design, allowed: designAllowed(plan, index) }));
  const available = catalogue.filter(({ allowed }) => allowed);
  const hasLocked = available.length < catalogue.length;
  const groupByCategory = showAll || !hasLocked;
  const groups = new Map<string, typeof catalogue>();
  for (const item of showAll ? catalogue : available) {
    const category = groupByCategory ? item.design.category : 'Available designs';
    const group = groups.get(category);
    if (group) group.push(item);
    else groups.set(category, [item]);
  }
  const upgrades = paidPlansAbove(plan);

  return (
    <main className="m-page m-page-designs">
      <DesignFonts />
      <header className="m-head">
        <h1 className="m-title">Designs</h1>
        <p className="m-sub">Preview designs before creating a draft. Choose Use design when you’re ready to open the editor.</p>
      </header>

      <div className="m-design-tools">
        <p className="m-meta">
          {`${available.length} of ${catalogue.length} designs available on your ${PLAN_LABELS[plan]} plan.`}
          {hasLocked && checkoutConfigured() && upgrades.length > 0 ? (
            <>{' '}<PlanUpgrade plans={upgrades} reason="designs" /></>
          ) : null}
        </p>
        {hasLocked ? (
          <nav className="m-design-filter" aria-label="Filter designs">
            <Link className={`btn ${showAll ? 'btn-ghost' : 'btn-primary'}`} href={AVAILABLE_DESIGNS} aria-current={showAll ? undefined : 'page'}>
              Available ({available.length})
            </Link>
            <Link className={`btn ${showAll ? 'btn-primary' : 'btn-ghost'}`} href={ALL_DESIGNS} aria-current={showAll ? 'page' : undefined}>
              All designs ({catalogue.length})
            </Link>
          </nav>
        ) : null}
      </div>

      {groups.size === 0 ? (
        <p className="filter-empty">No designs are available right now. Try again shortly.</p>
      ) : null}

      <DesignGallery
        showCategory={groupByCategory}
        requiredPlan={PLAN_LABELS.letter}
        groups={[...groups].map(([category, designs]) => ({
          category,
          designs: designs.map(({ design, allowed }) => ({
            name: design.name,
            allowed,
            artwork: {
              designSlug: design.slug,
              card: { ...defaultCard(design), layers: sampleLayers(design) },
            },
          })),
        }))}
      />
    </main>
  );
}
