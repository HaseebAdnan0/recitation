"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { PointStatusTag } from "@/components/billing/PointStatusTag";
import { useBilling } from "@/components/billing/useBilling";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Button, buttonClass } from "@/components/ui/Button";
import { CheckIcon } from "@/components/ui/CheckIcon";
import { Modal, Spinner } from "@/components/ui/Modal";
import { loadPaddle, postBilling } from "@/lib/billing/client";
import { CONTACT_EMAIL } from "@/lib/brand";
import { planBefore, planName, planPoints, planPrice, planTagline } from "@/lib/plans/describe";
import { isPaidPlan, PLANS, type PaidPlanId, type Plan, type PlanId } from "@/lib/plans/plans";
import { cn } from "@/lib/utils";

/** Paddle puts this in the address of payment links it emails. */
const PAYMENT_LINK_PARAM = "_ptxn";
const RECOMMENDED: PlanId = "pro";

export function PlanCards() {
  const t = useTranslator();
  const { user, status, busy, error, run, settle } = useBilling();
  const [signInOpen, setSignInOpen] = useState(false);
  const [chosen, setChosen] = useState<PaidPlanId | null>(null);

  const [switchingTo, setSwitchingTo] = useState<Plan | null>(null);

  const paddle = status?.paddle ?? null;
  const subscription = status?.subscription ?? null;

  useEffect(() => {
    if (!paddle || !new URLSearchParams(window.location.search).has(PAYMENT_LINK_PARAM)) return;
    const whenPaid = () => void run(() => settle((latest) => latest.subscription !== null));
    loadPaddle(paddle, whenPaid).catch((err) => run(() => Promise.reject(err)));
  }, [paddle, run, settle]);

  function buy(plan: PaidPlanId) {
    if (!paddle) return;
    setChosen(plan);
    const whenPaid = () => void run(() => settle((latest) => latest.subscription?.plan === plan));
    void run(async () => {
      const { transactionId } = await postBilling<{ transactionId: string }>("checkout", { plan });
      const { Checkout } = await loadPaddle(paddle, whenPaid);
      Checkout.open({ transactionId });
    });
  }

  function switchTo(plan: PaidPlanId) {
    setSwitchingTo(null);
    setChosen(plan);
    void run(async () => {
      await postBilling("change-plan", { plan });
      await settle((latest) => latest.subscription?.plan === plan);
    });
  }

  function choose(plan: PaidPlanId) {
    if (!user) setSignInOpen(true);
    else if (subscription) setSwitchingTo(PLANS[plan]);
    else buy(plan);
  }

  function action({ id }: Plan) {
    const variant = id === RECOMMENDED ? "onWhite" : "secondary";
    const note = (text: string) => (
      <Button disabled variant={variant}>
        {text}
      </Button>
    );
    const link = (href: string, text: string) => (
      <Link href={href} className={buttonClass({ variant })}>
        {text}
      </Link>
    );

    if (user?.plan === id) return note(t("plans.yours"));
    if (!isPaidPlan(id)) return link("/studio", t("hero.makeVideo"));
    if (status && !paddle?.plansForSale.includes(id)) return note(t("plans.comingSoon"));
    if (subscription?.paused || subscription?.endsAt) return link("/account", t("plans.manage"));
    if (!subscription && user && PLANS[user.plan].monthlyPrice > PLANS[id].monthlyPrice) {
      return note(t("plans.includedIn", { plan: planName(user.plan, t) }));
    }
    return (
      <Button variant={variant} disabled={!status || busy} onClick={() => choose(id)}>
        {busy && chosen === id && <Spinner className="h-4 w-4" />}
        {t(subscription ? "plans.switchTo" : "plans.get", { plan: planName(id, t) })}
      </Button>
    );
  }

  return (
    <>
      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
      {status && !paddle && (
        <p className="mb-6 text-center text-sm text-fg">
          {t.rich("plans.notOpen", {
            email: (
              <a href={`mailto:${CONTACT_EMAIL}`} className="underline underline-offset-4">
                <bdi>{CONTACT_EMAIL}</bdi>
              </a>
            ),
          })}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Object.values(PLANS).map((plan) => {
          const isRecommended = plan.id === RECOMMENDED;
          const quiet = isRecommended ? "text-black/65" : "text-muted";
          const before = planBefore(plan);
          return (
            <section
              key={plan.id}
              className={cn(
                "flex flex-col rounded-2xl border p-6",
                isRecommended ? "border-white bg-white text-black" : "border-border bg-surface text-fg",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{planName(plan.id, t)}</h2>
                {isRecommended && (
                  <span className="rounded-full bg-black px-2.5 py-1 text-xs font-medium leading-none text-white">
                    {t("plans.recommended")}
                  </span>
                )}
              </div>
              <p className={cn("mt-1 text-sm", quiet)}>{planTagline(plan.id, t)}</p>
              <p className={cn("my-5 text-sm", quiet)}>
                <span className={cn("text-4xl font-semibold", isRecommended ? "text-black" : "text-fg")}>
                  ${plan.monthlyPrice}
                </span>{" "}
                {t(plan.monthlyPrice === 0 ? "plans.forever" : "plans.aMonth")}
              </p>
              {action(plan)}
              <div className={cn("mt-6 border-t pt-5 text-sm", isRecommended ? "border-black/15" : "border-border")}>
                <p className="font-medium">
                  {before ? t("plans.everythingIn", { plan: planName(before.id, t) }) : t("plans.includes")}
                </p>
                <ul className={cn("mt-3 space-y-2.5", quiet)}>
                  {planPoints(plan, t).map(({ label, status: pointStatus }) => (
                    <li key={label} className="flex gap-2.5">
                      <CheckIcon className="mt-0.5" />
                      <span>
                        {label}
                        {pointStatus && <PointStatusTag status={pointStatus} />}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        })}
      </div>
      <Modal
        open={switchingTo !== null}
        onClose={() => setSwitchingTo(null)}
        title={switchingTo ? t("plans.switchTo", { plan: planName(switchingTo.id, t) }) : undefined}
        className="max-w-md"
      >
        {switchingTo && <SwitchPlan plan={switchingTo} onSwitch={switchTo} />}
      </Modal>
      <SignInDialog open={signInOpen} onClose={() => setSignInOpen(false)} />
    </>
  );
}

function SwitchPlan({ plan, onSwitch }: { plan: Plan; onSwitch: (plan: PaidPlanId) => void }) {
  const t = useTranslator();
  const { id } = plan;
  if (!isPaidPlan(id)) return null;
  return (
    <div className="space-y-5 p-5 text-sm">
      <p className="text-muted">
        {t("plans.confirmSwitch", { plan: planName(id, t), price: planPrice(plan, t) })}
      </p>
      <Button variant="primary" onClick={() => onSwitch(id)}>
        {t("plans.switchTo", { plan: planName(id, t) })}
      </Button>
    </div>
  );
}
