"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Eyebrow } from "@/components/ui/controls";
import { useUrlParams, type UrlParams } from "@/hooks/useUrlParams";
import { LIBRARY_SOURCES, librarySource, type LibrarySource } from "@/lib/library/source";
import { cn } from "@/lib/utils";

const SEARCH_DELAY_MS = 300;

/** A link to one recording or recitation, left behind by any new search. */
const NO_SINGLE_ITEM: UrlParams = { recording: null, recitation: null };

/** Parameters that mean something else, or nothing, in the other source. */
const SOURCE_ONLY_PARAMS: UrlParams = {
  ...NO_SINGLE_ITEM,
  sort: null,
  type: null,
  reciter: null,
  year: null,
  prayer: null,
  set: null,
};

/** The library's search, source and filters. */
export function LibrarySidebar({
  activeFilters,
  hideSource = false,
  children,
}: {
  activeFilters: number;
  hideSource?: boolean;
  children: React.ReactNode;
}) {
  const [params, setParams] = useUrlParams();
  const search = params.get("search") ?? "";
  const [searchText, setSearchText] = useState(search);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    const wanted = searchText.trim();
    if (wanted === search) return;
    const timer = window.setTimeout(() => setParams({ ...NO_SINGLE_ITEM, search: wanted }), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searchText, search, setParams]);

  function chooseSource(source: LibrarySource) {
    setParams({ ...SOURCE_ONLY_PARAMS, search: searchText.trim(), from: source === "archive" ? null : source });
  }

  return (
    <aside
      data-tour="recordings-filters"
      className="space-y-4 rounded-2xl border border-border bg-surface p-4 lg:sticky lg:top-20 lg:z-10 lg:w-72 lg:shrink-0"
    >
      <input
        type="search"
        value={searchText}
        onChange={(e) => setSearchText(e.target.value)}
        placeholder="Search surah, reciter or title"
        aria-label="Search the library"
        className="h-10 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong"
      />
      {!hideSource && (
        <div className="space-y-1.5">
          <Eyebrow>From</Eyebrow>
          <Dropdown
            label="From"
            options={[...LIBRARY_SOURCES]}
            value={librarySource(params.get("from"))}
            onChange={chooseSource}
          />
        </div>
      )}
      <Button
        size="sm"
        variant="secondary"
        className="w-full lg:hidden"
        aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen((open) => !open)}
      >
        {filtersOpen ? "Hide filters" : `Filters${activeFilters > 0 ? ` (${activeFilters})` : ""}`}
      </Button>
      <div className={cn("lg:block", !filtersOpen && "hidden")}>{children}</div>
    </aside>
  );
}
