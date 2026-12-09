"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getTranslation, getTranslationsByLanguage } from "@/lib/quran/api";
import { cn } from "@/lib/utils";

function titleCase(s: string) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Searchable, language-grouped translation selector (126 translations across
 * ~67 languages). English is listed first.
 */
export function TranslationPicker({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (id: number) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => getTranslationsByLanguage(), []);
  const selected = getTranslation(value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        language: g.language,
        items: g.items.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.authorName.toLowerCase().includes(q) ||
            g.language.includes(q),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, query]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/40"
      >
        <span className="min-w-0 truncate">
          {selected ? (
            <>
              <span className="truncate">{selected.name}</span>
              <span className="ml-2 text-xs text-faint">{titleCase(selected.languageName)}</span>
            </>
          ) : (
            <span className="text-muted">Select a translation…</span>
          )}
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-faint">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-2 max-h-80 w-full min-w-80 overflow-hidden rounded-xl border border-border bg-bg-soft shadow-2xl">
          <div className="border-b border-border p-2">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by language or translator…"
              className="w-full rounded-lg bg-surface px-3 py-2 text-sm outline-none placeholder:text-faint"
            />
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 && (
              <div className="px-3 py-6 text-center text-sm text-faint">No translations match</div>
            )}
            {filtered.map((g) => (
              <div key={g.language}>
                <div className="label-eyebrow sticky top-0 bg-bg-soft px-3 py-1.5">
                  {titleCase(g.language)}
                </div>
                {g.items.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onChange(t.id);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-white/5",
                      t.id === value && "text-emerald",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{t.name}</span>
                      {t.authorName && t.authorName !== t.name && (
                        <span className="block truncate text-xs text-faint">{t.authorName}</span>
                      )}
                    </span>
                    {t.id === value && (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="shrink-0">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
