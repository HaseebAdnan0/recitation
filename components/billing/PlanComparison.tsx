import { CheckIcon } from "@/components/ui/CheckIcon";
import { PLAN_COMPARISON } from "@/lib/plans/describe";
import { PLANS } from "@/lib/plans/plans";

/** Every plan side by side, one row for each thing that differs or is shared. */
export function PlanComparison() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-sm">
        <thead>
          <tr className="border-b border-border-strong">
            <th scope="col" className="py-3 pe-4 text-start font-normal text-muted">
              Feature
            </th>
            {Object.values(PLANS).map(({ id, name }) => (
              <th key={id} scope="col" className="w-24 px-2 py-3 text-center font-medium text-fg sm:w-32">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PLAN_COMPARISON.map(({ label, values }) => (
            <tr key={label} className="border-b border-border">
              <th scope="row" className="py-3 pe-4 text-start font-normal text-muted">
                {label}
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
  if (typeof value === "string") return value;
  return (
    <>
      {value ? <CheckIcon className="inline" /> : <span aria-hidden className="text-faint">–</span>}
      <span className="sr-only">{value ? "Included" : "Not included"}</span>
    </>
  );
}
