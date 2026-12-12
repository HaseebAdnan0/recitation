import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { planName } from "@/lib/plans/describe";
import { planWith, type PlanFeature } from "@/lib/plans/plans";

/** Names the plan a feature needs. */
export function PlanTag({ feature }: { feature: PlanFeature }) {
  const t = useTranslator();
  return (
    <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-gold">
      {planName(planWith(feature).id, t)}
    </span>
  );
}
