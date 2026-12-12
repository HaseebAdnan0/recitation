"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { useBilling } from "@/components/billing/useBilling";
import { Button, buttonClass } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { loadPaddle, postBilling } from "@/lib/billing/client";
import { planPoints, planPrice } from "@/lib/plans/describe";
import { isPaidPlan, PLANS, type PaidPlanId, type Plan } from "@/lib/plans/plans";
import { cn } from "@/lib/utils";

/** Paddle puts this in the address of payment links it emails. */
const PAYMENT_LINK_PARAM = "_ptxn";

export function PlanCards() {
  const { user, status, busy, error, run, settle } = useBilling();
  const [signInOpen, setSignInOpen] = useState(false);
  const [chosen, setChosen] = useState<PaidPlanId | null>(null);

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
    const { name } = PLANS[plan];
    const question = `Switch to ${name} for ${planPrice(PLANS[plan])}? Paddle charges or credits the difference for the rest of this month now.`;
    if (!window.confirm(question)) return;
    setChosen(plan);
    void run(async () => {
      await postBilling("change-plan", { plan });
      await settle((latest) => latest.subscription?.plan === plan);
    });
  }

  function choose(plan: PaidPlanId) {
    if (!user) setSignInOpen(true);
    else if (subscription) switchTo(plan);
    else buy(plan);
  }

  function action({ id, name }: Plan) {
    if (user?.plan === id) return <PlanNote>Your plan</PlanNote>;
    if (!isPaidPlan(id)) return <PlanLink href="/studio">Make a video</PlanLink>;
    if (status && !paddle) return <PlanNote>Not open yet</PlanNote>;
    if (subscription?.paused || subscription?.endsAt) return <PlanLink href="/account">Manage your plan</PlanLink>;
    if (!subscription && user?.plan === "team") return <PlanNote>Included in Team</PlanNote>;
    return (
      <Button variant="primary" disabled={!status || busy} onClick={() => choose(id)}>
        {busy && chosen === id && <Spinner className="h-4 w-4" />}
        {subscription ? `Switch to ${name}` : `Get ${name}`}
      </Button>
    );
  }

  return (
    <>
      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {Object.values(PLANS).map((plan) => (
          <section
            key={plan.id}
            className={cn(
              "flex flex-col gap-4 rounded-2xl border bg-surface p-5",
              user?.plan === plan.id ? "border-emerald/60" : "border-border",
            )}
          >
            <div>
              <h2 className="font-medium text-fg">{plan.name}</h2>
              <p className="mt-1 text-sm text-muted">
                <span className="text-3xl font-semibold text-fg">${plan.monthlyPrice}</span> a month
              </p>
            </div>
            <ul className="flex-1 list-disc space-y-1.5 pl-4 text-sm text-muted">
              {planPoints(plan).map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            {action(plan)}
          </section>
        ))}
      </div>
      {status && !paddle && <p className="mt-4 text-sm text-muted">Paid plans are not open yet.</p>}
      <SignInDialog open={signInOpen} onClose={() => setSignInOpen(false)} />
    </>
  );
}

function PlanNote({ children }: { children: string }) {
  return (
    <Button disabled variant="primary">
      {children}
    </Button>
  );
}

function PlanLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={buttonClass({})}>
      {children}
    </Link>
  );
}
