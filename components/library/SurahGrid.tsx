"use client";

import { useMemo, useState } from "react";
import type { SurahMeta } from "@/lib/types";
import { normalizeArabic } from "@/lib/utils";
import { Eyebrow } from "@/components/ui/controls";
import { SearchBar } from "@/components/library/SearchBar";
import { SurahCard } from "@/components/library/SurahCard";

/**
 * Client grid of all surahs with a search box filtering by number, English
 * name, simple (Latinised) name, or Arabic name.
 */
export function SurahGrid({ surahs }: { surahs: SurahMeta[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const raw = query.trim();
    if (!raw) return surahs;
    const q = raw.toLowerCase();
    const qArabic = normalizeArabic(raw);
    return surahs.filter((s) => {
      if (String(s.number) === q || String(s.number).includes(q)) return true;
      if (s.nameSimple.toLowerCase().includes(q)) return true;
      if (s.nameEnglish.toLowerCase().includes(q)) return true;
      // strip diacritics/hyphens for a forgiving Latin match too
      if (s.nameSimple.toLowerCase().replace(/[^a-z]/g, "").includes(q.replace(/[^a-z]/g, "")))
        return true;
      if (qArabic && normalizeArabic(s.nameArabic).includes(qArabic)) return true;
      return false;
    });
  }, [surahs, query]);

  return (
    <section data-tour="home-surahs" className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Eyebrow>All surahs</Eyebrow>
        <span className="text-xs text-faint">
          {filtered.length} of {surahs.length}
        </span>
      </div>

      <SearchBar value={query} onChange={setQuery} />

      {filtered.length === 0 ? (
        <div className="card flex flex-col items-center justify-center gap-1 px-6 py-16 text-center">
          <div className="font-display text-2xl text-fg">No surahs found</div>
          <p className="text-sm text-muted">Try a different name or number.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <SurahCard key={s.number} surah={s} />
          ))}
        </div>
      )}
    </section>
  );
}
