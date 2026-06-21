import type { Metadata } from "next";
import { ReportsAdmin } from "@/components/admin/ReportsAdmin";

export const metadata: Metadata = {
  title: "Moderation — Quran Studio",
  robots: { index: false, follow: false },
};

export default function AdminReportsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-10 sm:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl text-fg">Moderation</h1>
        <p className="text-sm text-muted">
          Open reports from the community. Delete a recitation to take it down, or
          dismiss a report if it&apos;s fine.
        </p>
      </header>
      <div className="mt-8">
        <ReportsAdmin />
      </div>
    </main>
  );
}
