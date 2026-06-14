"use client";

import { cn } from "@/lib/utils";

/** Controlled surah search input. */
export function SearchBar({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search a surah by name, number, or Arabic…"
        aria-label="Search surahs"
        className={cn(
          "h-12 w-full rounded-2xl border border-border bg-surface pl-11 pr-4 text-sm text-fg",
          "outline-none transition-colors placeholder:text-faint",
          "hover:border-border-strong focus-visible:border-emerald/60 focus-visible:ring-2 focus-visible:ring-emerald/30",
        )}
      />
    </div>
  );
}
