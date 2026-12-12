"use client";

import { useMemo } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import type { PlanId } from "@/lib/plans/plans";
import { configForPlan } from "@/lib/plans/studio-config";
import { useStudio } from "@/lib/store";
import type { StudioConfig } from "@/lib/types";

/** The viewer's plan. Free when signed out, or where accounts aren't set up. */
export function usePlan(): PlanId {
  return useSession().user?.plan ?? "free";
}

/** The open project's settings as the viewer's plan may use them, for previews and exports. */
export function usePlanConfig(): StudioConfig {
  const config = useStudio((s) => s.config);
  const plan = usePlan();
  return useMemo(() => configForPlan(config, plan), [config, plan]);
}
