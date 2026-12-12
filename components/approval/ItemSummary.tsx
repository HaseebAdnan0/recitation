import type { ApprovalItem, Decision } from "@/lib/approval/types";
import { PLATFORM_NAMES } from "@/lib/content-plan/labels";
import { segmentLabel } from "@/lib/quran/segments";
import { cn } from "@/lib/utils";

const DECISION_LABELS: Record<Decision, string> = { approved: "Approved", changes: "Changes asked" };

const postDate = (iso: string) => new Date(iso).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });

/** A planned video: what it is, when and where it goes out, and what clients decided. */
export function ItemSummary({ item }: { item: ApprovalItem }) {
  const { title, passage, reciter, platforms, postAt, decisions } = item;
  const subject = [passage && segmentLabel(passage), reciter].filter(Boolean).join(" · ");
  const standing = decisions.at(-1);
  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 break-words text-sm font-medium text-fg">{title}</h3>
        {standing && (
          <span className={cn("shrink-0 text-xs", standing.decision === "approved" ? "text-emerald" : "text-gold")}>
            {DECISION_LABELS[standing.decision]}
          </span>
        )}
      </div>
      {subject && <p className="text-xs text-muted">{subject}</p>}
      <p className="text-xs text-muted">
        {[postDate(postAt), ...platforms.map((platform) => PLATFORM_NAMES[platform])].join(" · ")}
      </p>
      {decisions.length > 0 && (
        <ul className="space-y-1.5 border-s border-border ps-3">
          {decisions.map(({ id, author, decision, comment }) => (
            <li key={id} className="text-sm">
              <span className="text-xs text-muted">
                {author}: {DECISION_LABELS[decision]}
              </span>
              {comment && <p className="whitespace-pre-wrap break-words text-fg">{comment}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
