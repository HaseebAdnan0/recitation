import type { Metadata } from "next";
import Link from "next/link";
import { PlanCards } from "@/components/billing/PlanCards";
import { PlanComparison } from "@/components/billing/PlanComparison";
import { BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";
import { getTranslator } from "@/lib/i18n/server";
import type { Translator } from "@/lib/i18n/translator";
import { PLANS, REFUND_DAYS } from "@/lib/plans/plans";
import { YOUTUBE_APPROVED } from "@/lib/publish/reviews";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return {
    title: t("pricing.title"),
    description: t("pricing.description", { brand: BRAND_NAME, free: t("plans.freeForEveryone", { count: PLANS.free.exportMinutes ?? 0 }) }),
  };
}

const questionsAndAnswers = (t: Translator) => [
  { question: t("pricing.minutesQuestion"), answer: t("pricing.minutesAnswer", { brand: BRAND_NAME }) },
  { question: t("pricing.carryQuestion"), answer: t("pricing.carryAnswer") },
  { question: t("pricing.cancelQuestion"), answer: t("pricing.cancelAnswer") },
  { question: t("pricing.refundQuestion"), answer: t("pricing.refundAnswer", { count: REFUND_DAYS }) },
  { question: t("pricing.switchQuestion"), answer: t("pricing.switchAnswer") },
  { question: t("pricing.teamQuestion"), answer: t("pricing.teamAnswer", { count: PLANS.team.seats }) },
];

const HEADING_CLASS = "text-center font-display text-3xl text-fg";

export default async function PricingPage() {
  const t = await getTranslator();
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-14 sm:px-8">
      <h1 className="text-center font-display text-5xl text-fg">{t("pricing.heading")}</h1>
      <p className="mt-3 text-center text-muted">{t("pricing.intro")}</p>
      <div className="mt-10">
        <PlanCards />
      </div>
      {!YOUTUBE_APPROVED && <p className="mt-6 text-center text-sm text-muted">{t("plans.reviewNote")}</p>}
      <p className="mt-6 text-center text-sm text-muted">
        {t.rich("pricing.terms", {
          refunds: (
            <Link href="/refunds" className="text-fg underline underline-offset-4">
              {t("pricing.refunds", { count: REFUND_DAYS })}
            </Link>
          ),
        })}
      </p>
      <p className="mt-2 text-center text-sm text-muted">
        {t.rich("pricing.cantPay", {
          email: (
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-fg underline underline-offset-4">
              <bdi>{CONTACT_EMAIL}</bdi>
            </a>
          ),
        })}
      </p>

      <section className="mt-20">
        <h2 className={HEADING_CLASS}>{t("pricing.compare")}</h2>
        <div className="mt-6">
          <PlanComparison />
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-2xl">
        <h2 className={HEADING_CLASS}>{t("pricing.questions")}</h2>
        <div className="mt-6 border-t border-border-strong">
          {questionsAndAnswers(t).map(({ question, answer }) => (
            <details key={question} className="group border-b border-border text-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium text-fg [&::-webkit-details-marker]:hidden">
                {question}
                <span aria-hidden className="text-muted transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-4 text-muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
