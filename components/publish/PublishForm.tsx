"use client";

import { Button, buttonClass } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";

export const FIELD_CLASS =
  "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-border-strong disabled:opacity-60";

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm text-muted">{label}</span>
      {children}
    </label>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
      {children}
    </p>
  );
}

/** Upload bar. Null progress means the other service is working. */
export function UploadProgress({ label, progress }: { label: string; progress: number | null }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm text-fg">
        <Spinner className="h-4 w-4 text-emerald" />
        {label}
        {progress !== null && <span className="tabular-nums text-muted">{Math.round(progress * 100)}%</span>}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn(
            "h-full rounded-full bg-emerald transition-[width] duration-200",
            progress === null && "animate-pulse opacity-60",
          )}
          style={{ width: `${(progress ?? 1) * 100}%` }}
        />
      </div>
    </div>
  );
}

export function PublishDone({
  message,
  link,
  linkLabel,
  onBack,
}: {
  message: string;
  link: string | null;
  linkLabel: string;
  onBack: () => void;
}) {
  return (
    <div className="space-y-4">
      <p role="status" className="text-sm text-fg">
        {message}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
        {link && (
          <a href={link} target="_blank" rel="noreferrer" className={buttonClass({ variant: "primary" })}>
            {linkLabel}
          </a>
        )}
      </div>
    </div>
  );
}
