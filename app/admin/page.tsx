import type { Metadata } from "next";
import { OverviewAdmin } from "@/components/admin/OverviewAdmin";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <section aria-labelledby="overview-heading" className="space-y-4">
      <h2 id="overview-heading" className="text-lg font-medium text-fg">
        Overview
      </h2>
      <OverviewAdmin />
    </section>
  );
}
