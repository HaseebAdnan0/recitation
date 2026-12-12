"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useBilling } from "@/components/billing/useBilling";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Button, buttonClass } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { postBilling } from "@/lib/billing/client";
import type { BillingStatus } from "@/lib/billing/types";
import { BRAND_NAME } from "@/lib/brand";
import type { Translator } from "@/lib/i18n/translator";
import { planLabel, planName, planPrice } from "@/lib/plans/describe";
import { PLANS, type PlanId } from "@/lib/plans/plans";
import type { MonthlyUsage } from "@/lib/usage/limits";

function planNote(plan: PlanId, { subscription, grant }: BillingStatus, t: Translator): string | null {
  if (subscription?.paused) return t("account.paused", { plan: planName(subscription.plan, t) });
  if (subscription?.endsAt) {
    const day = t.day(new Date(subscription.endsAt));
    return t("account.endsOn", { plan: planName(subscription.plan, t), day });
  }
  if (subscription) return planPrice(PLANS[subscription.plan], t);
  return grant === plan ? t("account.gift", { brand: BRAND_NAME }) : null;
}

/** The signed-in user's plan and how much of the month's minutes is used. */
export function AccountPlan() {
  const t = useTranslator();
  const { user, status, busy, error, run, settle } = useBilling();
  const [usage, setUsage] = useState<MonthlyUsage | null>(null);
  const plan = user?.plan;

  useEffect(() => {
    if (!plan) return;
    let current = true;
    fetch("/api/usage", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<MonthlyUsage>) : null))
      .then((found) => current && setUsage(found))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [plan]);

  if (!status) return <PageSpinner />;
  if (!plan) return <p className="text-sm text-muted">{t("account.unavailable")}</p>;

  const { subscription } = status;
  const note = planNote(plan, status, t);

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
          <h2 className="font-medium text-fg">{planLabel(plan, t)}</h2>
          {note && <p className="mt-1 text-sm text-muted">{note}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/pricing" className={buttonClass({ size: "sm" })}>
            {t("account.seePlans")}
          </Link>
          {subscription?.endsAt && (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void keepPlan()}>
              {t("account.keep", { plan: planName(subscription.plan, t) })}
            </Button>
          )}
          {subscription && (
            <Button size="sm" disabled={busy} onClick={() => void openPortal()}>
              {t(subscription.endsAt ? "account.manage" : "account.manageOrCancel")}
            </Button>
          )}
        </div>
      </div>
      {error && <p className="text-sm text-red-300">{error}</p>}
      {usage?.exports && <UsageBar label={t("account.exportUsage")} {...usage.exports} />}
      {usage && <UsageBar label={t("account.usage")} usedMinutes={usage.usedMinutes} limitMinutes={usage.limitMinutes} />}
    </section>
  );
}

function UsageBar({ label, usedMinutes, limitMinutes }: { label: string; usedMinutes: number; limitMinutes: number }) {
  const t = useTranslator();
  return (
    <label className="block space-y-2 text-sm">
      <span className="flex justify-between gap-4 text-muted">
        {label}
        <span className="shrink-0 tabular-nums text-fg">
          {t("account.usedMinutes", { used: usedMinutes, count: limitMinutes })}
        </span>
      </span>
      <progress
        value={usedMinutes}
        max={limitMinutes}
        className="block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-white/10 [&::-moz-progress-bar]:bg-emerald [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-emerald"
      />
    </label>
  );
}
