import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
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

const TYPE_ORDER = Object.keys(RECORDING_TYPES);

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

const FILTERS = [
  { name: "type", title: "Type", allLabel: "All types" },
  { name: "reciter", title: "Reciter", allLabel: "All reciters" },
  { name: "year", title: "Year", allLabel: "All years" },
  { name: "prayer", title: "Prayer", allLabel: "All prayers" },
  { name: "surah", title: "Surah", allLabel: "All surahs" },
  { name: "set", title: "Set or riwayah", allLabel: "All sets" },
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
    <div className="space-y-4">
      {FILTERS.map(({ name, title, allLabel }) => {
        const selected = filters[name] ?? "";
        const choices = choicesFor(name, options[name], selected);
        if (choices.length === 0 || name === hidden) return null;
        return (
          <div key={name} className="space-y-1.5">
            <Eyebrow>{title}</Eyebrow>
            <Dropdown
              label={title}
              options={[
                { value: "", label: allLabel },
                ...choices.map(({ value, label, count }) => ({ value, label, detail: count.toLocaleString("en") })),
              ]}
              value={selected}
              onChange={(value) => onChoose(name, value)}
            />
          </div>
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
