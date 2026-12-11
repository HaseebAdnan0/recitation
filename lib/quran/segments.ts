import type { VerseTiming } from "@/lib/types";
import { getSurah } from "@/lib/quran/api";

export interface AyahRef {
  surah: number;
  ayah: number;
}

/** A continuous stretch of the mushaf, which may cross from one surah into the next. */
export interface AyahSpan {
  start: AyahRef;
  end: AyahRef;
}

/** Consecutive ayahs of one surah. */
export interface AyahSegment {
  surah: number;
  fromAyah: number;
  toAyah: number;
}

export function parseVerseKey(verseKey: string): AyahRef {
  const [surah, ayah] = verseKey.split(":").map(Number);
  return { surah, ayah };
}

export function ayahCount(surah: number): number {
  return getSurah(surah)?.versesCount ?? 1;
}

/** True when `a` comes after `b` in the mushaf. */
export function isAfter(a: AyahRef, b: AyahRef): boolean {
  return a.surah !== b.surah ? a.surah > b.surah : a.ayah > b.ayah;
}

/** One segment per surah the span touches. */
export function segmentsOfSpan({ start, end }: AyahSpan): AyahSegment[] {
  const segments: AyahSegment[] = [];
  for (let surah = start.surah; surah <= end.surah; surah++) {
    segments.push({
      surah,
      fromAyah: surah === start.surah ? start.ayah : 1,
      toAyah: surah === end.surah ? end.ayah : ayahCount(surah),
    });
  }
  return segments;
}

/** Segments joined into spans wherever one carries straight on into the next surah. */
export function spansOfSegments(segments: AyahSegment[]): AyahSpan[] {
  const spans: AyahSpan[] = [];
  for (const { surah, fromAyah, toAyah } of segments) {
    const end = { surah, ayah: toAyah };
    const last = spans.at(-1);
    const carriesOn =
      last &&
      fromAyah === 1 &&
      surah === last.end.surah + 1 &&
      last.end.ayah === ayahCount(last.end.surah);
    if (carriesOn) last.end = end;
    else spans.push({ start: { surah, ayah: fromAyah }, end });
  }
  return spans;
}

/** The ayahs a recording recites, grouped wherever it changes surah or jumps to another ayah. */
export function segmentsOfTimings(timings: VerseTiming[]): AyahSegment[] {
  const segments: AyahSegment[] = [];
  for (const { surah, ayah } of timings.map((t) => parseVerseKey(t.verseKey))) {
    const last = segments.at(-1);
    if (last && last.surah === surah && ayah === last.toAyah + 1) last.toAyah = ayah;
    else segments.push({ surah, fromAyah: ayah, toAyah: ayah });
  }
  return segments;
}

/** The segment with the most ayahs, which names a recording with several. */
export function longestSegment(segments: AyahSegment[]): AyahSegment | undefined {
  const size = (s: AyahSegment) => s.toAyah - s.fromAyah;
  return segments.reduce<AyahSegment | undefined>(
    (best, s) => (best && size(best) >= size(s) ? best : s),
    undefined,
  );
}

/** Such as "Al-Fatihah 1 to 7". */
export function segmentLabel({ surah, fromAyah, toAyah }: AyahSegment): string {
  const name = getSurah(surah)?.nameSimple ?? `Surah ${surah}`;
  return fromAyah === toAyah ? `${name} ${fromAyah}` : `${name} ${fromAyah} to ${toAyah}`;
}

/** Such as "Al-Fatihah 1:1-7". */
export function segmentReference({ surah, fromAyah, toAyah }: AyahSegment): string {
  const range = fromAyah === toAyah ? fromAyah : `${fromAyah}-${toAyah}`;
  return `${getSurah(surah)?.nameSimple ?? "Surah"} ${surah}:${range}`;
}

/** Such as "Al-Fatihah 1 to 7, Al-Ahzab 1 to 33". */
export function segmentsLabel(segments: AyahSegment[]): string {
  return segments.map(segmentLabel).join(", ");
}
