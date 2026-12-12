"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useBilling } from "@/components/billing/useBilling";
import { Button, buttonClass } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { postBilling } from "@/lib/billing/client";
import type { BillingStatus } from "@/lib/billing/types";
import { BRAND_NAME } from "@/lib/brand";
import { planPrice } from "@/lib/plans/describe";
import { PLANS, type PlanId } from "@/lib/plans/plans";
import type { AiUsage } from "@/lib/usage/limits";

function planNote(plan: PlanId, { subscription, grant }: BillingStatus): string | null {
  if (subscription?.paused) return `Your ${PLANS[subscription.plan].name} plan is paused.`;
  if (subscription?.endsAt) {
    const day = new Date(subscription.endsAt).toLocaleDateString("en-US", { dateStyle: "long" });
    return `Canceled. ${PLANS[subscription.plan].name} ends on ${day}.`;
  }
  if (subscription) return planPrice(PLANS[subscription.plan]);
  return grant === plan ? `Given to you free by ${BRAND_NAME}.` : null;
}

/** The signed-in user's plan and how much of the month's minutes is used. */
export function AccountPlan() {
  const { user, status, busy, error, run, settle } = useBilling();
  const [usage, setUsage] = useState<AiUsage | null>(null);
  const plan = user?.plan;

  useEffect(() => {
    if (!plan) return;
    let current = true;
    fetch("/api/usage", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<AiUsage>) : null))
      .then((found) => current && setUsage(found))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [plan]);

  if (!status) return <PageSpinner />;
  if (!plan) return <p className="text-sm text-muted">Accounts are not set up on this server.</p>;

  const { subscription } = status;
  const note = planNote(plan, status);

  const openPortal = () =>
    run(async () => {
      const { url } = await postBilling<{ url: string }>("portal");
      window.location.assign(url);
    });
  const keepPlan = () =>
    run(async () => {
      await postBilling("resume");
      await settle((latest) => latest.subscription?.endsAt === null);
    });

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-medium text-fg">{PLANS[plan].name} plan</h2>
          {note && <p className="mt-1 text-sm text-muted">{note}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/pricing" className={buttonClass({ size: "sm" })}>
            See plans
          </Link>
          {subscription?.endsAt && (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void keepPlan()}>
              Keep {PLANS[subscription.plan].name}
            </Button>
          )}
          {subscription && (
            <Button size="sm" disabled={busy} onClick={() => void openPortal()}>
              {subscription.endsAt ? "Manage" : "Manage or cancel"}
            </Button>
          )}
        </div>
      </div>
      {error && <p className="text-sm text-red-300">{error}</p>}
      {usage && (
        <label className="block space-y-2 text-sm">
          <span className="flex justify-between gap-4 text-muted">
            Finding ayahs in recordings this month
            <span className="shrink-0 tabular-nums text-fg">
              {usage.usedMinutes} of {usage.limitMinutes} minutes
            </span>
          </span>
          <progress
            value={usage.usedMinutes}
            max={usage.limitMinutes}
            className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-white/10 [&::-moz-progress-bar]:bg-emerald [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-emerald"
          />
        </label>
      )}
    </section>
  );
}
