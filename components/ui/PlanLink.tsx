import Link from "next/link";
import { PlanTag } from "@/components/ui/PlanTag";
import type { PlanFeature } from "@/lib/plans/plans";

/** Stands in for something the user's plan leaves out, and opens the plans. */
export function PlanLink({ feature, children }: { feature: PlanFeature; children: React.ReactNode }) {
  return (
    <Link
      href="/pricing"
      className="flex h-10 items-center justify-between rounded-xl border border-border bg-surface px-3 text-sm text-muted transition-colors hover:border-border-strong hover:text-fg"
    >
      {children}
      <PlanTag feature={feature} />
    </Link>
  );
}
