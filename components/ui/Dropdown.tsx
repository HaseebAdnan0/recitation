"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { useDismiss } from "@/hooks/useDismiss";
import { cn } from "@/lib/utils";

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  detail?: string;
  /** A small label after the name. */
  tag?: React.ReactNode;
  /** Opens this page instead of being chosen. */
  href?: string;
}

/** A list longer than this gets its own search box. */
const SEARCHABLE_OPTIONS = 12;

const OPTION_CLASS =
  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition-colors hover:bg-white/5";

/** A button that opens a list to choose from. */
export function Dropdown<T extends string>({
  label,
  placeholder,
  options,
  value,
  onChange,
  align = "left",
  side = "bottom",
  className,
}: {
  label: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  options: Array<DropdownOption<T>>;
  value: T | undefined;
  onChange: (value: T) => void;
  /** The edge the list lines up with. Mirrored in right-to-left languages. */
  align?: "left" | "right";
  side?: "top" | "bottom";
  className?: string;
}) {
  const t = useTranslator();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);
  const wanted = search.trim().toLowerCase();
  const found = options.filter((option) => option.label.toLowerCase().includes(wanted));

  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => {
          setSearch("");
          setOpen((isOpen) => !isOpen);
        }}
        aria-label={selected ? `${label}: ${selected.label}` : label}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex h-10 w-full items-center gap-1.5 rounded-xl border border-border bg-surface px-2 text-sm text-fg outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/40"
      >
        {selected?.icon}
        <span className={cn("min-w-0 flex-1 truncate text-start", !selected && "text-muted")}>
          {selected?.label ?? placeholder}
        </span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-muted" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div
          className={cn(
            "absolute z-30 w-max min-w-full max-w-[min(22rem,calc(100vw-2.5rem))] rounded-xl border border-border bg-bg-soft p-1 shadow-2xl",
            align === "right" ? "end-0" : "start-0",
            side === "top" ? "bottom-full mb-1" : "mt-1",
          )}
        >
          {options.length > SEARCHABLE_OPTIONS && (
            <input
              type="search"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("common.find", { label: label.toLowerCase() })}
              aria-label={t("common.find", { label: label.toLowerCase() })}
              className="mb-1 h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-fg outline-none focus:border-border-strong"
            />
          )}
          <div role="listbox" aria-label={label} className="max-h-72 overflow-y-auto">
            {found.map((option) => {
              const content = (
                <>
                  {option.icon}
                  <bdi className="min-w-0 flex-1 truncate">{option.label}</bdi>
                  {option.tag}
                  {option.detail && <span className="whitespace-nowrap ps-3 text-xs tabular-nums text-muted">{option.detail}</span>}
                </>
              );
              if (option.href) {
                return (
                  <Link key={option.value} href={option.href} role="option" aria-selected={false} className={cn(OPTION_CLASS, "text-muted")}>
                    {content}
                  </Link>
                );
              }
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={cn(OPTION_CLASS, option.value === value ? "text-emerald" : "text-fg")}
                >
                  {content}
                </button>
              );
            })}
            {found.length === 0 && <p className="px-2.5 py-2 text-sm text-muted">{t("common.nothingFound")}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
