"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { AutopilotCard } from "@/components/autopilot/AutopilotCard";
import { AutopilotForm } from "@/components/autopilot/AutopilotForm";
import { FormError } from "@/components/publish/PublishForm";
import { Button, buttonClass } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { useAutopilotMaker } from "@/hooks/useAutopilotMaker";
import { loadAutopilots } from "@/lib/autopilot/client";
import type { AutopilotOverview, ItemProgress } from "@/lib/autopilot/types";
import { planAllows, planWith } from "@/lib/plans/plans";
import { messageOf } from "@/lib/request-json";

/** The user's autopilots, and a form to add one. */
export function AutopilotPanel() {
  const { user } = useSession();
  const isAllowed = planAllows(user?.plan ?? "free", "autopilot");
  const [overview, setOverview] = useState<AutopilotOverview | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOverview(await loadAutopilots());
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const showProgress = useCallback((itemId: string, status: ItemProgress) => {
    setOverview(
      (prev) =>
        prev && {
          ...prev,
          autopilots: prev.autopilots.map((autopilot) => ({
            ...autopilot,
            items: autopilot.items.map((item) =>
              item.id === itemId && item.status !== "posted" ? { ...item, status } : item,
            ),
          })),
        },
    );
  }, []);
  const showMade = useCallback((itemId: string) => showProgress(itemId, "made"), [showProgress]);
  const maker = useAutopilotMaker(showMade);

  /** Make a change, then show the autopilots as they are now. */
  async function change(action: () => Promise<unknown>) {
    setIsBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(messageOf(err));
    }
    await load();
    setIsBusy(false);
  }

  if (!overview) return error ? <FormError>{error}</FormError> : <PageSpinner />;

  const { autopilots, used, limit } = overview;
  const hasRoom = isAllowed && used < limit;
  const isFormOpen = hasRoom && (isAdding || autopilots.length === 0);
  return (
    <div className="space-y-4">
      {error && <FormError>{error}</FormError>}
      {!isAllowed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
          <p className="text-sm text-fg">Autopilot needs the {planWith("autopilot").name} plan.</p>
          <Link href="/pricing" className={buttonClass({ variant: "primary", size: "sm" })}>
            See plans
          </Link>
        </div>
      )}
      {isFormOpen && (
        <AutopilotForm
          onSaved={() => {
            setIsAdding(false);
            void load();
          }}
          onCancel={autopilots.length > 0 ? () => setIsAdding(false) : null}
        />
      )}
      {isAllowed && !isFormOpen && (
        <div className="flex items-center gap-3">
          <Button variant="primary" disabled={!hasRoom} onClick={() => setIsAdding(true)}>
            New autopilot
          </Button>
          <span className="text-xs text-muted">
            {used} of {limit} used
          </span>
        </div>
      )}
      {autopilots.map((autopilot) => (
        <AutopilotCard
          key={autopilot.id}
          autopilot={autopilot}
          isAllowed={isAllowed}
          isBusy={isBusy}
          maker={maker}
          onChange={change}
          onPosted={(itemId) => showProgress(itemId, "posted")}
        />
      ))}
    </div>
  );
}
