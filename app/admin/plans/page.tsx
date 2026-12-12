import type { Metadata } from "next";
import { PlanGrants } from "@/components/admin/PlanGrants";

export const metadata: Metadata = { title: "Plan grants" };

export default function AdminPlansPage() {
  return (
    <section aria-labelledby="plans-heading" className="space-y-4">
      <h2 id="plans-heading" className="text-lg font-medium text-fg">
        Plan grants
      </h2>
      <PlanGrants />
    </section>
  );
}
