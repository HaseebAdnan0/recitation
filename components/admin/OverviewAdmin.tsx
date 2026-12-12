"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageSpinner } from "@/components/ui/Modal";
import type { AdminOverview } from "@/lib/admin/types";

const LOAD_ERROR = "The counts failed to load. Reload the page to try again.";

const COUNTS: Array<{ name: keyof AdminOverview; label: string; href?: string }> = [
  { name: "users", label: "Users" },
  { name: "payingPlans", label: "Paying plans" },
  { name: "grantedPlans", label: "Granted plans", href: "/admin/plans" },
  { name: "openReports", label: "Open reports", href: "/admin/reports" },
  { name: "aiMinutesThisMonth", label: "AI minutes this month" },
];

const CARD_CLASS = "block rounded-2xl border border-border bg-surface p-4";

async function fetchOverview(signal: AbortSignal): Promise<AdminOverview> {
  const res = await fetch("/api/admin/overview", { cache: "no-store", signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as AdminOverview;
}

/** How the site is doing, in a few counts. */
export function OverviewAdmin() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchOverview(controller.signal)
      .then(setOverview)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  if (failed) {
    return (
      <p role="alert" className="text-sm text-red-300">
        {LOAD_ERROR}
      </p>
    );
  }
  if (!overview) return <PageSpinner />;

  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {COUNTS.map(({ name, label, href }) => {
        const content = (
          <>
            <span className="block text-sm text-muted">{label}</span>
            <span className="mt-1 block text-3xl tabular-nums text-fg">{overview[name].toLocaleString("en")}</span>
          </>
        );
        return (
          <li key={name}>
            {href ? (
              <Link href={href} className={`${CARD_CLASS} transition-colors hover:border-border-strong`}>
                {content}
              </Link>
            ) : (
              <div className={CARD_CLASS}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
