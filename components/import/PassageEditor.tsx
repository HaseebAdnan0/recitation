"use client";

import { useState } from "react";
import { getSurahs } from "@/lib/quran/api";
import { reviewPassage } from "@/lib/quran/waqf";
import { ayahCount, isAfter, type AyahRef, type AyahSpan } from "@/lib/quran/segments";
import { useManySurahWords } from "@/hooks/useSurahWords";
import { PassageWarnings } from "@/components/passage/PassageWarnings";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { clamp } from "@/lib/utils";

const SURAHS = getSurahs();

const FIELD =
  "w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors focus:border-border-strong";

/** An ayah number, held as typed until the field loses focus. */
function AyahInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (ayah: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft === null) return;
    onChange(clamp(Math.round(Number(draft)) || value, min, max));
    setDraft(null);
  }

  return (
    <input
      type="number"
      aria-label={label}
      min={min}
      max={max}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && commit()}
      className={FIELD}
    />
  );
}

function EdgeFields({
  edge,
  value,
  earliest,
  onChange,
}: {
  edge: "Start" | "End";
  value: AyahRef;
  /** The first ayah allowed here. */
  earliest: AyahRef;
  onChange: (ref: AyahRef) => void;
}) {
  return (
    <div className="space-y-2">
      <Eyebrow>{edge}</Eyebrow>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
        <select
          aria-label={`${edge} surah`}
          value={value.surah}
          onChange={(e) => {
            const surah = Number(e.target.value);
            onChange({ surah, ayah: edge === "Start" ? 1 : ayahCount(surah) });
          }}
          className={FIELD}
        >
          {SURAHS.filter((s) => s.number >= earliest.surah).map((s) => (
            <option key={s.number} value={s.number} className="bg-bg-soft">
              {`${s.number}. ${s.nameSimple} (${s.versesCount} ayahs)`}
            </option>
          ))}
        </select>
        <AyahInput
          label={`${edge} ayah`}
          value={value.ayah}
          min={value.surah === earliest.surah ? earliest.ayah : 1}
          max={ayahCount(value.surah)}
          onChange={(ayah) => onChange({ ...value, ayah })}
        />
      </div>
    </div>
  );
}

const FIRST_AYAH: AyahRef = { surah: 1, ayah: 1 };

/** Chooses the passages recited in a recording, in order. */
export function PassageEditor({
  spans,
  onChange,
}: {
  spans: AyahSpan[];
  onChange: (spans: AyahSpan[]) => void;
}) {
  const words = useManySurahWords(spans.flatMap((s) => [s.start.surah, s.end.surah]));

  function update(index: number, next: AyahSpan) {
    onChange(spans.map((s, i) => (i === index ? next : s)));
  }

  function moveStart(index: number, start: AyahRef) {
    const { start: previous, end } = spans[index];
    const newSurah = start.surah !== previous.surah;
    const wholeSurah = { surah: start.surah, ayah: ayahCount(start.surah) };
    update(index, { start, end: newSurah ? wholeSurah : isAfter(start, end) ? start : end });
  }

  function add() {
    onChange([...spans, { start: FIRST_AYAH, end: { surah: 1, ayah: ayahCount(1) } }]);
  }

  function review({ start, end }: AyahSpan) {
    const startAyahs = words?.get(start.surah);
    const endAyahs = words?.get(end.surah);
    if (!startAyahs?.length || !endAyahs?.length) return null;
    return {
      start: reviewPassage(startAyahs, { fromAyah: start.ayah, toAyah: ayahCount(start.surah) }).start,
      end: reviewPassage(endAyahs, { fromAyah: 1, toAyah: end.ayah }).end,
    };
  }

  return (
    <div className="space-y-3">
      {spans.map((span, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-border p-4">
          {spans.length > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-fg">Passage {i + 1}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onChange(spans.filter((_, j) => j !== i))}
              >
                Remove
              </Button>
            </div>
          )}
          <EdgeFields
            edge="Start"
            value={span.start}
            earliest={FIRST_AYAH}
            onChange={(start) => moveStart(i, start)}
          />
          <EdgeFields
            edge="End"
            value={span.end}
            earliest={span.start}
            onChange={(end) => update(i, { ...span, end: isAfter(span.start, end) ? span.start : end })}
          />
          {/* The audio is fixed, so these are heads-ups, not one-click fixes. */}
          <div className="min-h-18">
            <PassageWarnings
              review={review(span)}
              passage={{ fromAyah: span.start.ayah, toAyah: span.end.ayah }}
            />
          </div>
        </div>
      ))}
      <Button variant="secondary" size="sm" onClick={add}>
        Add another passage
      </Button>
    </div>
  );
}
