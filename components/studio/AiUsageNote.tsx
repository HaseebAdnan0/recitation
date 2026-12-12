"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { MessageText } from "@/components/ui/MessageText";
import { quotaMessage, type AiUsage } from "@/lib/usage/limits";

/** How much of this month's ayah detection is left. */
export function AiUsageNote() {
  const { user } = useSession();
  const userId = user?.id;
  const [usage, setUsage] = useState<AiUsage | null>(null);

  useEffect(() => {
    if (userId === undefined) return;
    let current = true;
    fetch("/api/usage", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<AiUsage>) : null))
      .then((found) => current && setUsage(found))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [userId]);

  if (!usage) return null;
  const left = Math.max(0, usage.limitMinutes - usage.usedMinutes);
  return (
    <p className="text-center text-xs text-muted">
      {left > 0 ? (
        `${left} of ${usage.limitMinutes} minutes left this month${usage.isShared ? " for your team" : ""} for finding ayahs in recordings.`
      ) : (
        <MessageText text={quotaMessage(0, usage.limitMinutes, usage.isShared)} />
      )}
    </p>
  );
}
