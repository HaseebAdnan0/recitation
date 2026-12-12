"use client";

import Link from "next/link";
import { useSession } from "@/components/auth/SessionProvider";
import { Button, buttonClass } from "@/components/ui/Button";
import { PlanTag } from "@/components/ui/PlanTag";
import { planAllows, type PlanFeature } from "@/lib/plans/plans";

/** A button for a paid feature. On a plan without it, a link to the plans. */
export function PlanButton({
  feature,
  disabled,
  onClick,
  children,
}: {
  feature: PlanFeature;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  const { user, loading } = useSession();
  if (!loading && !planAllows(user?.plan ?? "free", feature)) {
    return (
      <Link href="/pricing" className={buttonClass({ size: "sm" })}>
        {children}
        <PlanTag feature={feature} />
      </Link>
    );
  }
  return (
    <Button variant="secondary" size="sm" disabled={loading || disabled} onClick={onClick}>
      {children}
    </Button>
  );
}
