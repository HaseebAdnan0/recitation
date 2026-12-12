"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { useBilling } from "@/components/billing/useBilling";
import { Button, buttonClass } from "@/components/ui/Button";
import { CheckIcon } from "@/components/ui/CheckIcon";
import { Modal, Spinner } from "@/components/ui/Modal";
import { loadPaddle, postBilling } from "@/lib/billing/client";
import { PLAN_TAGLINES, planBefore, planPoints, planPrice } from "@/lib/plans/describe";
import { isPaidPlan, PLANS, type PaidPlanId, type Plan, type PlanId } from "@/lib/plans/plans";
import { cn } from "@/lib/utils";

/** Paddle puts this in the address of payment links it emails. */
const PAYMENT_LINK_PARAM = "_ptxn";
const RECOMMENDED: PlanId = "pro";

export function PlanCards() {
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

  function action({ id, name }: Plan) {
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

    if (user?.plan === id) return note("Your plan");
    if (!isPaidPlan(id)) return link("/studio", "Make a video");
    if (status && !paddle?.plansForSale.includes(id)) return note("Not open yet");
    if (subscription?.paused || subscription?.endsAt) return link("/account", "Manage your plan");
    if (!subscription && user && PLANS[user.plan].monthlyPrice > PLANS[id].monthlyPrice) {
      return note(`Included in ${PLANS[user.plan].name}`);
    }
    return (
      <Button variant={variant} disabled={!status || busy} onClick={() => choose(id)}>
        {busy && chosen === id && <Spinner className="h-4 w-4" />}
        {subscription ? `Switch to ${name}` : `Get ${name}`}
      </Button>
    );
  }

  return (
    <>
      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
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
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                {isRecommended && (
                  <span className="rounded-full bg-black px-2.5 py-1 text-xs font-medium leading-none text-white">
                    Recommended
                  </span>
                )}
              </div>
              <p className={cn("mt-1 text-sm", quiet)}>{PLAN_TAGLINES[plan.id]}</p>
              <p className={cn("my-5 text-sm", quiet)}>
                <span className={cn("text-4xl font-semibold", isRecommended ? "text-black" : "text-fg")}>
                  ${plan.monthlyPrice}
                </span>{" "}
                {plan.monthlyPrice === 0 ? "forever" : "a month"}
              </p>
              {action(plan)}
              <div className={cn("mt-6 border-t pt-5 text-sm", isRecommended ? "border-black/15" : "border-border")}>
                <p className="font-medium">{before ? `Everything in ${before.name}, plus:` : "Includes:"}</p>
                <ul className={cn("mt-3 space-y-2.5", quiet)}>
                  {planPoints(plan).map((point) => (
                    <li key={point} className="flex gap-2.5">
                      <CheckIcon className="mt-0.5" />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          );
        })}
      </div>
      {status && !paddle && <p className="mt-4 text-sm text-muted">Paid plans are not open yet.</p>}
      <Modal
        open={switchingTo !== null}
        onClose={() => setSwitchingTo(null)}
        title={switchingTo ? `Switch to ${switchingTo.name}` : undefined}
        className="max-w-md"
      >
        {switchingTo && <SwitchPlan plan={switchingTo} onSwitch={switchTo} />}
      </Modal>
      <SignInDialog open={signInOpen} onClose={() => setSignInOpen(false)} />
    </>
  );
}

function SwitchPlan({ plan, onSwitch }: { plan: Plan; onSwitch: (plan: PaidPlanId) => void }) {
  const { id, name } = plan;
  if (!isPaidPlan(id)) return null;
  return (
    <div className="space-y-5 p-5 text-sm">
      <p className="text-muted">
        {name} is {planPrice(plan)}. The difference for the rest of this month is charged or credited now.
      </p>
      <Button variant="primary" onClick={() => onSwitch(id)}>
        Switch to {name}
      </Button>
    </div>
  );
}
