import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { getSurah } from "@/lib/quran/api";
import { setLabel } from "@/lib/recordings/labels";
import {
  PRAYER_LABELS,
  RECORDING_RECITERS,
  RECORDING_TYPES,
  type RecordingFilter,
  type RecordingFilters,
  type RecordingListResponse,
  type RecordingOption,
  type RecordingPrayer,
  type RecordingType,
} from "@/lib/recordings/types";
import { cn } from "@/lib/utils";

const TYPE_ORDER = Object.keys(RECORDING_TYPES);

/** A list longer than this gets its own search box. */
const SEARCHABLE_CHOICES = 12;

interface Choice extends RecordingOption {
  label: string;
}

const CHOICE_LABELS: Record<RecordingFilter, (value: string) => string> = {
  type: (value) => RECORDING_TYPES[value as RecordingType]?.label ?? value,
  reciter: (value) => RECORDING_RECITERS[value] ?? value,
  year: (value) => `${value} H`,
  prayer: (value) => PRAYER_LABELS[value as RecordingPrayer] ?? value,
  surah: (value) => `${value}. ${getSurah(Number(value))?.nameSimple ?? ""}`,
  set: (value) => setLabel(value),
};

const CHOICE_ORDER: Record<RecordingFilter, (a: Choice, b: Choice) => number> = {
  type: (a, b) => TYPE_ORDER.indexOf(a.value) - TYPE_ORDER.indexOf(b.value),
  // The server sends the most popular first.
  reciter: () => 0,
  year: (a, b) => Number(b.value) - Number(a.value),
  prayer: (a, b) => b.count - a.count,
  surah: (a, b) => Number(a.value) - Number(b.value),
  set: (a, b) => a.label.localeCompare(b.label),
};

interface FilterProps {
  title: string;
  allLabel: string;
  choices: Choice[];
  selected: string;
  onChoose: (value: string) => void;
}

function FilterList({ title, allLabel, choices, selected, onChoose }: FilterProps) {
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const found = choices.filter(({ label }) => label.toLowerCase().includes(wanted));
  const rows = [...(wanted ? [] : [{ value: "", label: allLabel, count: null }]), ...found];
  return (
    <div className="space-y-1.5">
      <Eyebrow>{title}</Eyebrow>
      {choices.length > SEARCHABLE_CHOICES && (
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Find a ${title.toLowerCase()}`}
          aria-label={`Find a ${title.toLowerCase()}`}
          className="h-9 w-full rounded-xl border border-border bg-surface-2 px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong"
        />
      )}
      <div role="group" aria-label={title} className="max-h-64 lg:max-h-96 space-y-0.5 overflow-y-auto">
        {rows.map(({ value, label, count }) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === selected}
            onClick={() => onChoose(value)}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors",
              value === selected ? "bg-emerald/15 text-emerald" : "text-muted hover:bg-white/[0.06] hover:text-fg",
            )}
          >
            <span>{label}</span>
            {count !== null && <span className="text-xs tabular-nums text-faint">{count.toLocaleString("en")}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function FilterSelect({ title, allLabel, choices, selected, onChoose }: FilterProps) {
  return (
    <label className="block space-y-1.5">
      <Eyebrow>{title}</Eyebrow>
      <select
        value={selected}
        onChange={(e) => onChoose(e.target.value)}
        className="h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong"
      >
        <option value="" className="bg-bg-soft">
          {allLabel}
        </option>
        {choices.map(({ value, label, count }) => (
          <option key={value} value={value} className="bg-bg-soft">
            {`${label} (${count.toLocaleString("en")})`}
          </option>
        ))}
      </select>
    </label>
  );
}

const FILTERS = [
  { name: "type", title: "Type", allLabel: "All types", Control: FilterList },
  { name: "reciter", title: "Reciter", allLabel: "All reciters", Control: FilterList },
  { name: "year", title: "Year", allLabel: "All years", Control: FilterSelect },
  { name: "prayer", title: "Prayer", allLabel: "All prayers", Control: FilterSelect },
  { name: "surah", title: "Surah", allLabel: "All surahs", Control: FilterSelect },
  { name: "set", title: "Quran set or riwayah", allLabel: "All sets", Control: FilterSelect },
] as const satisfies ReadonlyArray<{ name: RecordingFilter; [key: string]: unknown }>;

function choicesFor(filter: RecordingFilter, options: RecordingOption[], selected: string): Choice[] {
  const listed = options.some(({ value }) => value === selected);
  const all = selected && !listed ? [...options, { value: selected, count: 0 }] : options;
  return all
    .map((option) => ({ ...option, label: CHOICE_LABELS[filter](option.value) }))
    .sort(CHOICE_ORDER[filter]);
}

export function RecordingFilterSidebar({
  options,
  filters,
  hidden,
  onChoose,
  onClear,
}: {
  options: RecordingListResponse["options"];
  filters: RecordingFilters;
  /** A filter to leave out. */
  hidden?: RecordingFilter;
  onChoose: (filter: RecordingFilter, value: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-5">
      {FILTERS.map(({ name, title, allLabel, Control }) => {
        const selected = filters[name] ?? "";
        const choices = choicesFor(name, options[name], selected);
        if (choices.length === 0 || name === hidden) return null;
        return (
          <Control
            key={name}
            title={title}
            allLabel={allLabel}
            choices={choices}
            selected={selected}
            onChoose={(value) => onChoose(name, value)}
          />
        );
      })}
      {Object.keys(filters).length > 0 && (
        <Button size="sm" variant="secondary" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}
