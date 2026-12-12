import { planWith, type PlanFeature } from "@/lib/plans/plans";

/** Names the plan a feature needs. */
export function PlanTag({ feature }: { feature: PlanFeature }) {
  return (
    <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-gold">
      {planWith(feature).name}
    </span>
  );
}
