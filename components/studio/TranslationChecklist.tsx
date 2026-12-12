"use client";

import { useMemo, useState } from "react";
import { getTranslation, getTranslationsByLanguage } from "@/lib/quran/api";
import { languageLabel } from "@/lib/quran/languages";

/** Every translation as a checkbox, those ticked when it opens first. */
export function TranslationChecklist({ value, onChange }: { value: number[]; onChange: (ids: number[]) => void }) {
  const [query, setQuery] = useState("");
  const [first] = useState(value);

  const translations = useMemo(() => {
    const ticked = first.flatMap((id) => getTranslation(id) ?? []);
    const others = getTranslationsByLanguage().flatMap(({ items }) => items.filter(({ id }) => !first.includes(id)));
    return [...ticked, ...others];
  }, [first]);

  const search = query.trim().toLowerCase();
  const shown = translations.filter(({ name, authorName, languageName }) =>
    [name, authorName, languageName].some((text) => text.toLowerCase().includes(search)),
  );

  function toggle(id: number) {
    onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id]);
  }

  return (
    <div role="group" aria-label="Translations" className="overflow-hidden rounded-xl border border-border bg-surface">
      <input
        type="search"
        aria-label="Search translations"
        placeholder="Search languages"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="w-full border-b border-border bg-transparent px-3 py-2 text-sm outline-none placeholder:text-faint"
      />
      <div className="h-44 overflow-y-auto py-1">
        {shown.map(({ id, name, languageName }) => (
          <label key={id} className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm hover:bg-white/5">
            <input
              type="checkbox"
              checked={value.includes(id)}
              onChange={() => toggle(id)}
              className="size-4 shrink-0 accent-emerald"
            />
            <span className="shrink-0">{languageLabel(languageName)}</span>
            <span className="min-w-0 truncate text-xs text-faint">{name}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="px-3 py-6 text-center text-sm text-faint">No matches</p>}
      </div>
    </div>
  );
}
