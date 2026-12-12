import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { paddleConfig, type PaddleConfig } from "@/lib/billing/config";
import { paddleSubscription, type PaddleSubscription } from "@/lib/billing/subscriptions";
import type { SessionUser } from "@/lib/community/types";

export function billingError(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

/** Log why Paddle refused, and tell the user something they can act on. */
export function paddleFailed(action: string, err: unknown, message: string): NextResponse {
  console.error(`billing/${action} failed:`, err instanceof Error ? err.message : "unknown error");
  return billingError(message, 502);
}

export async function requireBilling(): Promise<{ user: SessionUser; config: PaddleConfig } | NextResponse> {
  const user = await requireUser("Sign in to manage your plan.");
  if (user instanceof NextResponse) return user;
  const config = paddleConfig();
  return config ? { user, config } : billingError("Paid plans are not open yet.", 503);
}

export async function requireSubscription(): Promise<
  { user: SessionUser; config: PaddleConfig; subscription: PaddleSubscription } | NextResponse
> {
  const billing = await requireBilling();
  if (billing instanceof NextResponse) return billing;
  const subscription = await paddleSubscription(billing.user.id);
  return subscription ? { ...billing, subscription } : billingError("You have no paid plan.", 404);
}
