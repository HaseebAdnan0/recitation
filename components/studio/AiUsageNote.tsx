"use client";

import { MessageText } from "@/components/ui/MessageText";
import { useAiUsage } from "@/hooks/useAiUsage";
import { quotaMessage } from "@/lib/usage/limits";

/** How much of this month's ayah detection is left. */
export function AiUsageNote() {
  const { usage } = useAiUsage();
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
