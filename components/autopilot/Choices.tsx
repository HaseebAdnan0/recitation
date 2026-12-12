"use client";

import { cn } from "@/lib/utils";

/** A row of buttons of which any number can be on. */
export function Choices<T extends string | number>({
  label,
  options,
  chosen,
  onChange,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  chosen: T[];
  onChange: (chosen: T[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(({ value, label: name }) => {
        const isChosen = chosen.includes(value);
        return (
          <button
            key={value}
            type="button"
            aria-pressed={isChosen}
            onClick={() => onChange(isChosen ? chosen.filter((other) => other !== value) : [...chosen, value])}
            className={cn(
              "rounded-xl border px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-emerald/40",
              isChosen
                ? "border-emerald/60 bg-emerald/10 text-emerald"
                : "border-border bg-surface text-muted hover:border-border-strong hover:text-fg",
            )}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
