// ─────────────────────────────────────────────────────────────────────────
// Waqf (pause sign) rules: judge whether a passage starts and ends at a sound
// point. Pure + unit-testable (no I/O, no DOM).
//
// A "cut" is the gap AFTER a word. A passage starts just after one cut and
// ends at another, so both of its edges are judged by the same rule:
//   - ayah end, no لا sign            → ok
//   - any cut on a لا sign             → high  (the meaning runs on)
//   - mid-ayah on a pause sign         → soft  (allowed, but mid-ayah)
//   - mid-ayah with no pause sign      → high  (cuts mid-phrase)
//
// Signs come from Quran.com word text. The Indo-Pak script carries لا on ayah
// ends (e.g. 107:4), which the Madani/Uthmani script leaves unmarked, so both
// scripts are read and the stricter sign wins.
// ─────────────────────────────────────────────────────────────────────────

import type { PassageRange, WaqfMark } from "@/lib/types";

export type CutSeverity = "ok" | "soft" | "high";

export interface CutVerdict {
  severity: CutSeverity;
  mark?: WaqfMark;
  message: string;
}

/** The gap after word `word` of ayah `ayah`. `{ayah: 0, word: 0}` is the surah start. */
export interface CutPoint {
  ayah: number;
  word: number;
}

/** The minimum per-ayah shape the rules need: word positions and their signs. */
export interface AyahStops {
  number: number;
  words?: Array<{ position: number; stopMark?: WaqfMark }>;
}

export interface PassageReview {
  start: CutVerdict;
  end: CutVerdict;
  /** Nearest earlier start at an ayah end that is safe, when `start` is not ok. */
  startFix?: PassageRange;
  /** Nearest later end at an ayah end that is safe, when `end` is not ok. */
  endFix?: PassageRange;
}

const SIGN_TO_MARK: Record<string, WaqfMark> = {
  "ۘ": "lazim",
  "ؕ": "mutlaq",
  "ۗ": "qili",
  "ۚ": "jaiz",
  "ۖ": "sila",
  "ۛ": "muanaqa",
  "ۙ": "la",
};

/** Strongest first. `la` is handled separately: it overrides everything. */
const STOP_STRENGTH: WaqfMark[] = ["lazim", "mutlaq", "qili", "jaiz", "sila", "muanaqa"];

export const MARK_LABEL: Record<WaqfMark, string> = {
  lazim: "م (stop required)",
  mutlaq: "ط (full stop)",
  qili: "قلی (stop preferred)",
  jaiz: "ج (stop allowed)",
  sila: "صلی (continue preferred)",
  muanaqa: "∴ (paired stop)",
  la: "لا (do not stop)",
};

/** How far to search for a safe ayah end when suggesting a fix. */
const MAX_FIX_DISTANCE_AYAHS = 5;

/**
 * Read the pause sign attached to a word from one or more renderings of it
 * (Uthmani, Indo-Pak). A لا in any script wins; otherwise the strongest stop.
 */
export function readStopMark(...texts: Array<string | undefined>): WaqfMark | undefined {
  const found = new Set<WaqfMark>();
  for (const text of texts) {
    if (!text) continue;
    for (const ch of text) {
      const mark = SIGN_TO_MARK[ch];
      if (mark) found.add(mark);
    }
  }
  if (found.has("la")) return "la";
  return STOP_STRENGTH.find((m) => found.has(m));
}

function byNumber(ayahs: AyahStops[]): Map<number, AyahStops> {
  return new Map(ayahs.map((a) => [a.number, a]));
}

function wordCount(ayah: AyahStops | undefined): number {
  return ayah?.words?.length ?? 0;
}

function isAyahEnd(ayah: AyahStops | undefined, word: number): boolean {
  const count = wordCount(ayah);
  return count === 0 || word >= count;
}

function markAt(ayah: AyahStops | undefined, word: number): WaqfMark | undefined {
  return ayah?.words?.find((w) => w.position === word)?.stopMark;
}

/** Judge a single cut. The surah's first and last gaps are always sound. */
export function judgeCut(ayahs: AyahStops[], cut: CutPoint): CutVerdict {
  if (cut.ayah === 0) return { severity: "ok", message: "Starts at the beginning of the surah." };

  const map = byNumber(ayahs);
  const ayah = map.get(cut.ayah);
  const lastAyah = Math.max(...ayahs.map((a) => a.number));
  const atAyahEnd = isAyahEnd(ayah, cut.word);
  const mark = markAt(ayah, atAyahEnd ? wordCount(ayah) : cut.word);

  if (atAyahEnd && cut.ayah === lastAyah) {
    return { severity: "ok", message: "Ends at the end of the surah." };
  }
  if (mark === "la") {
    return {
      severity: "high",
      mark,
      message: atAyahEnd
        ? `Ayah ${cut.ayah} ends with لا: its meaning runs into the next ayah.`
        : `Ayah ${cut.ayah} has a لا sign here: do not stop or start at this point.`,
    };
  }
  if (atAyahEnd) return { severity: "ok", mark, message: `Ayah ${cut.ayah} ends here.` };
  if (mark) {
    return {
      severity: "soft",
      mark,
      message: `Mid-ayah cut at a ${MARK_LABEL[mark]} sign in ayah ${cut.ayah}. Allowed, though an ayah end reads better.`,
    };
  }
  return {
    severity: "high",
    message: `No pause sign after word ${cut.word} of ayah ${cut.ayah}: this cuts mid-phrase.`,
  };
}

/** The cut just before the passage's first word. */
export function startCutOf(ayahs: AyahStops[], range: PassageRange): CutPoint {
  if (range.startWord && range.startWord > 1) {
    return { ayah: range.fromAyah, word: range.startWord - 1 };
  }
  if (range.fromAyah <= 1) return { ayah: 0, word: 0 };
  const previous = byNumber(ayahs).get(range.fromAyah - 1);
  return { ayah: range.fromAyah - 1, word: Math.max(1, wordCount(previous)) };
}

/** The cut just after the passage's last word. */
export function endCutOf(ayahs: AyahStops[], range: PassageRange): CutPoint {
  const last = byNumber(ayahs).get(range.toAyah);
  return { ayah: range.toAyah, word: range.endWord ?? Math.max(1, wordCount(last)) };
}

function isSafeAyahEnd(ayahs: AyahStops[], ayah: number): boolean {
  if (ayah === 0) return true;
  const end = { ayah, word: Math.max(1, wordCount(byNumber(ayahs).get(ayah))) };
  return judgeCut(ayahs, end).severity === "ok";
}

/** Start the passage earlier, right after the nearest safe ayah end. */
function suggestStart(ayahs: AyahStops[], range: PassageRange): PassageRange | undefined {
  const searchFrom = range.startWord && range.startWord > 1 ? range.fromAyah - 1 : range.fromAyah - 2;
  for (let ayah = searchFrom; ayah >= Math.max(0, searchFrom - MAX_FIX_DISTANCE_AYAHS); ayah--) {
    if (isSafeAyahEnd(ayahs, ayah)) {
      return { ...range, fromAyah: ayah + 1, startWord: undefined };
    }
  }
  return undefined;
}

/** End the passage later, at the nearest safe ayah end. */
function suggestEnd(ayahs: AyahStops[], range: PassageRange): PassageRange | undefined {
  const lastAyah = Math.max(...ayahs.map((a) => a.number));
  const searchFrom = range.endWord ? range.toAyah : range.toAyah + 1;
  for (let ayah = searchFrom; ayah <= Math.min(lastAyah, searchFrom + MAX_FIX_DISTANCE_AYAHS); ayah++) {
    if (isSafeAyahEnd(ayahs, ayah)) return { ...range, toAyah: ayah, endWord: undefined };
  }
  return undefined;
}

/** Judge both edges of a passage and suggest the nearest sound edges. */
export function reviewPassage(ayahs: AyahStops[], range: PassageRange): PassageReview {
  const start = judgeCut(ayahs, startCutOf(ayahs, range));
  const end = judgeCut(ayahs, endCutOf(ayahs, range));
  return {
    start,
    end,
    startFix: start.severity === "ok" ? undefined : suggestStart(ayahs, range),
    endFix: end.severity === "ok" ? undefined : suggestEnd(ayahs, range),
  };
}

/** Collapse a sorted ayah selection into the passage it spans. */
export function passageOf(
  ayahNumbers: number[],
  trim: { startWord?: number | null; endWord?: number | null } = {},
): PassageRange | null {
  if (ayahNumbers.length === 0) return null;
  return {
    fromAyah: ayahNumbers[0],
    toAyah: ayahNumbers[ayahNumbers.length - 1],
    startWord: trim.startWord ?? undefined,
    endWord: trim.endWord ?? undefined,
  };
}
