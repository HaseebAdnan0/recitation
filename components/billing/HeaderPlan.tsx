"use client";

import Link from "next/link";
import { useSession } from "@/components/auth/SessionProvider";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { buttonClass } from "@/components/ui/Button";
import { planLabel, planName } from "@/lib/plans/describe";

/** Header link to upgrade on the Free plan, or the name of the plan the user is on. */
export function HeaderPlan() {
  const t = useTranslator();
  const { user } = useSession();
  if (!user) return null;

  if (user.plan === "free") {
    return (
      <Link href="/pricing" className={buttonClass({ size: "sm", variant: "gold" })}>
        {t("nav.upgrade")}
      </Link>
    );
  }
  return (
    <Link
      href="/account"
      aria-label={planLabel(user.plan, t)}
      className="hidden rounded-full border border-gold/40 px-2.5 py-1 text-xs font-medium text-gold transition-colors hover:border-gold sm:block"
    >
      {planName(user.plan, t)}
    </Link>
  );
}
