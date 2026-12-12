"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { Eyebrow } from "@/components/ui/controls";
import { getSurahs } from "@/lib/quran/api";

const SURAH_OPTIONS = [
  { value: "", label: "All surahs" },
  ...getSurahs().map(({ number, nameSimple }) => ({ value: String(number), label: `${number}. ${nameSimple}` })),
];

export type CommunityFilter = "reciter" | "surah";

/** Filters for recitations people shared. */
export function CommunityFilters({
  reciter,
  surah,
  onChoose,
  onClear,
}: {
  reciter: string;
  surah: string;
  onChoose: (filter: CommunityFilter, value: string) => void;
  onClear: () => void;
}) {
  const [reciters, setReciters] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/reciters", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { reciters?: string[] }) => setReciters(data.reciters ?? []))
      .catch(() => setReciters([]));
  }, []);

  const names = [...new Set([...reciters, ...(reciter ? [reciter] : [])])];

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Eyebrow>Reciter</Eyebrow>
        <Dropdown
          label="Reciter"
          options={[{ value: "", label: "All reciters" }, ...names.map((name) => ({ value: name, label: name }))]}
          value={reciter}
          onChange={(value) => onChoose("reciter", value)}
        />
      </div>
      <div className="space-y-1.5">
        <Eyebrow>Surah</Eyebrow>
        <Dropdown
          label="Surah"
          options={SURAH_OPTIONS}
          value={surah}
          onChange={(value) => onChoose("surah", value)}
        />
      </div>
      {(reciter || surah) && (
        <Button size="sm" variant="secondary" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
