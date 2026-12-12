"use client";

import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { PointStatusTag } from "@/components/billing/PointStatusTag";
import { CheckIcon } from "@/components/ui/CheckIcon";
import { planComparison, planName } from "@/lib/plans/describe";
import { PLANS } from "@/lib/plans/plans";

/** Every plan side by side, one row for each thing that differs or is shared. */
export function PlanComparison() {
  const t = useTranslator();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <thead>
          <tr className="border-b border-border-strong">
            <th scope="col" className="py-3 pe-4 text-start font-normal text-muted">
              {t("plans.feature")}
            </th>
            {Object.values(PLANS).map(({ id }) => (
              <th key={id} scope="col" className="w-24 px-2 py-3 text-center font-medium text-fg sm:w-32">
                {planName(id, t)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {planComparison(t).map(({ label, values, status }) => (
            <tr key={label} className="border-b border-border">
              <th scope="row" className="py-3 pe-4 text-start font-normal text-muted">
                {label}
                {status && <PointStatusTag status={status} />}
              </th>
              {values.map((value, column) => (
                <td key={column} className="px-2 py-3 text-center tabular-nums text-fg">
                  <ComparisonValue value={value} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ComparisonValue({ value }: { value: string | boolean }) {
  const t = useTranslator();
  if (typeof value === "string") return value;
  return (
    <>
      {value ? <CheckIcon className="inline" /> : <span aria-hidden className="text-faint">–</span>}
      <span className="sr-only">{t(value ? "plans.included" : "plans.notIncluded")}</span>
    </>
  );
}
