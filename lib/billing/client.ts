// Billing calls from the browser, and Paddle's checkout window.

import type { BillingStatus } from "@/lib/billing/types";
import type { PaidPlanId } from "@/lib/plans/plans";

const PADDLE_JS = "https://cdn.paddle.com/paddle/v2/paddle.js";
const POLL_MS = 2_000;
const MAX_POLLS = 30;

interface PaddleJs {
  Environment: { set(environment: "sandbox"): void };
  Initialize(options: {
    token: string;
    checkout: { settings: { displayMode: "overlay"; theme: "dark"; allowLogout: boolean } };
    eventCallback: (event: { name?: string }) => void;
  }): void;
  Checkout: { open(options: { transactionId: string }): void };
}

declare global {
  interface Window {
    Paddle?: PaddleJs;
  }
}

type PaddleKeys = NonNullable<BillingStatus["paddle"]>;

let loading: Promise<PaddleJs> | null = null;
let onPaid: () => void = () => {};

async function startPaddle({ clientToken, sandbox }: PaddleKeys): Promise<PaddleJs> {
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PADDLE_JS;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("The checkout did not load. Turn off any ad blocker and try again."));
    };
    document.head.append(script);
  });
  const paddle = window.Paddle;
  if (!paddle) throw new Error("The checkout did not load. Try again.");
  if (sandbox) paddle.Environment.set("sandbox");
  paddle.Initialize({
    token: clientToken,
    checkout: { settings: { displayMode: "overlay", theme: "dark", allowLogout: false } },
    eventCallback: (event) => {
      if (event.name === "checkout.completed") onPaid();
    },
  });
  return paddle;
}

/** Paddle.js allows one setup per page. It also opens the purchase named in a `_ptxn` address by itself. */
export function loadPaddle(keys: PaddleKeys, whenPaid: () => void): Promise<PaddleJs> {
  onPaid = whenPaid;
  loading ??= startPaddle(keys).catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}

export async function fetchBilling(): Promise<BillingStatus> {
  const res = await fetch("/api/billing", { cache: "no-store" });
  if (!res.ok) throw new Error("Your plan did not load. Reload the page.");
  return (await res.json()) as BillingStatus;
}

export async function postBilling<T>(
  action: "checkout" | "change-plan" | "resume" | "portal",
  body: { plan?: PaidPlanId } = {},
): Promise<T> {
  const res = await fetch(`/api/billing/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data;
}

/** Paddle tells our server about a change a few seconds later. False if that takes too long. */
export async function waitForBilling(isDone: (status: BillingStatus) => boolean): Promise<boolean> {
  for (let poll = 0; poll < MAX_POLLS; poll++) {
    const status = await fetchBilling().catch(() => null);
    if (status && isDone(status)) return true;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return false;
}
