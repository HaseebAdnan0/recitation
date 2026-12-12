import type { Metadata } from "next";
import Link from "next/link";
import { PlanCards } from "@/components/billing/PlanCards";
import { PlanComparison } from "@/components/billing/PlanComparison";
import { BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";
import { FREE_FOR_EVERYONE } from "@/lib/plans/describe";
import { PLANS, REFUND_DAYS } from "@/lib/plans/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description: `What ${BRAND_NAME} costs. ${FREE_FOR_EVERYONE}`,
};

const QUESTIONS = [
  {
    question: "What are the minutes for?",
    answer: `${BRAND_NAME} listens to a recording and finds the ayahs in it. Each minute of audio it listens to counts. Making, downloading and posting videos uses no minutes.`,
  },
  {
    question: "Do unused minutes carry over?",
    answer: "No. The count starts again on the 1st of every month.",
  },
  {
    question: "Can I cancel?",
    answer: "Yes, at any time on your account page. You keep the plan until the end of the month you paid for.",
  },
  {
    question: "Can I get a refund?",
    answer: `Yes. Ask within ${REFUND_DAYS} days of a payment and you get all of it back.`,
  },
  {
    question: "Can I switch plans?",
    answer: "Yes. You are charged or credited the difference for the rest of the month.",
  },
  {
    question: "How does Team work?",
    answer: `Up to ${PLANS.team.seats} people, you included, get everything in Team and share its minutes.`,
  },
];

const HEADING_CLASS = "text-center font-display text-3xl text-fg";

export default function PricingPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-14 sm:px-8">
      <h1 className="text-center font-display text-5xl text-fg">Pick your plan</h1>
      <p className="mt-3 text-center text-muted">Start free. Upgrade when you need more.</p>
      <div className="mt-10">
        <PlanCards />
      </div>
      <p className="mt-6 text-center text-sm text-muted">
        US dollars, plus tax where it applies. Renews monthly, cancel any time.{" "}
        <Link href="/refunds" className="text-fg underline underline-offset-4">
          {REFUND_DAYS}-day refund policy
        </Link>
      </p>
      <p className="mt-2 text-center text-sm text-muted">
        Can&apos;t pay? Email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="text-fg underline underline-offset-4">
          {CONTACT_EMAIL}
        </a>
      </p>

      <section className="mt-20">
        <h2 className={HEADING_CLASS}>Compare plans</h2>
        <div className="mt-6">
          <PlanComparison />
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-2xl">
        <h2 className={HEADING_CLASS}>Questions</h2>
        <div className="mt-6 border-t border-border-strong">
          {QUESTIONS.map(({ question, answer }) => (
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
