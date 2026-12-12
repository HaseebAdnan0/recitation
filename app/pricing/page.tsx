import type { Metadata } from "next";
import { PlanCards } from "@/components/billing/PlanCards";
import { MessageText } from "@/components/ui/MessageText";
import { BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";
import { FREE_FOR_EVERYONE } from "@/lib/plans/describe";
import { REFUND_DAYS } from "@/lib/plans/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description: `What ${BRAND_NAME} costs. ${FREE_FOR_EVERYONE}`,
};

export default function PricingPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 pb-24 pt-10 sm:px-8">
      <h1 className="font-display text-3xl text-fg">Pricing</h1>
      <p className="mt-2 text-sm text-fg">{FREE_FOR_EVERYONE}</p>
      <div className="mt-8">
        <PlanCards />
      </div>
      <div className="mt-6 space-y-2 text-sm text-muted">
        <p>
          <MessageText text={`Students, masjids and anyone who can't pay: email ${CONTACT_EMAIL} for Pro free.`} />
        </p>
        <p>Prices are in US dollars. Tax may be added at checkout. Cancel at any time, with a full refund within {REFUND_DAYS} days of any payment.</p>
      </div>
    </main>
  );
}
