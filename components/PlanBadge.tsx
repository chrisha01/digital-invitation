import { PLAN_LABELS, type PlanKey } from '@/lib/plan-caps';

/**
 * The plan a feature or design needs, as a mark rather than a word.
 *
 * The badge draws its own diamond; the plan's name stays for a screen reader and
 * a hover, so the mark is a badge with a name rather than a riddle. One
 * component, so every lock announces the same plan.
 */
export default function PlanBadge({ plan = 'letter' }: { plan?: PlanKey }) {
  return (
    <span className="m-premium-badge" title={`${PLAN_LABELS[plan]} plan and above`}>
      <span className="sr-only">{PLAN_LABELS[plan]} plan and above</span>
    </span>
  );
}
