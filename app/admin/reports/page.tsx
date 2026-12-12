import type { Metadata } from "next";
import { ReportsAdmin } from "@/components/admin/ReportsAdmin";

export const metadata: Metadata = { title: "Reports" };

export default function AdminReportsPage() {
  return (
    <section aria-labelledby="reports-heading" className="space-y-4">
      <h2 id="reports-heading" className="text-lg font-medium text-fg">
        Reports
      </h2>
      <ReportsAdmin />
    </section>
  );
}
