import type { Metadata } from "next";
import { PlanGrants } from "@/components/admin/PlanGrants";

export const metadata: Metadata = {
  title: "Free plans",
  robots: { index: false, follow: false },
};

export default function AdminPlansPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-10 sm:px-8">
      <h1 className="font-display text-3xl text-fg">Free plans</h1>
      <div className="mt-8">
        <PlanGrants />
      </div>
    </main>
  );
}
