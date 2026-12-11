"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  detail?: string;
}

/** A button that opens a list to choose from. */
export function Dropdown<T extends string>({
  label,
  placeholder,
  options,
  value,
  onChange,
  align = "left",
  className,
}: {
  label: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  options: Array<DropdownOption<T>>;
  value: T | undefined;
  onChange: (value: T) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-label={selected ? `${label}: ${selected.label}` : label}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-10 w-full items-center gap-1.5 rounded-xl border border-border bg-surface px-2 text-sm text-fg outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/40"
      >
        {selected?.icon}
        <span className={cn("min-w-0 flex-1 truncate text-left", !selected && "text-muted")}>
          {selected?.label ?? placeholder}
        </span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-muted" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={label}
          className={cn(
            "absolute z-30 mt-1 w-max min-w-full rounded-xl border border-border bg-bg-soft p-1 shadow-2xl",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-white/5",
                option.value === value ? "text-emerald" : "text-fg",
              )}
            >
              {option.icon}
              <span className="flex-1 whitespace-nowrap">{option.label}</span>
              {option.detail && <span className="whitespace-nowrap pl-3 text-xs tabular-nums text-muted">{option.detail}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
