// Finds when each ayah and word is recited in some audio. SERVER ONLY.

import type { AlignmentResult, AlignmentWord, RecitedPassage, SpokenWord, VerseTiming } from "@/lib/types";
import { anchorsIn, chunkRun, findRecitedRuns, rejoinOpenings, type RecitedRun } from "@/lib/align/detect-passage";
import { getPassageIndex, getQuranText } from "@/lib/align/quran-text";
import { deriveVerseBoundaries } from "@/lib/align/sequence-align";
import { followReciter } from "@/lib/align/spoken-words";
import { transcribePieces, type AudioPiece, type TranscriptionKeys } from "@/lib/align/transcribe";
import { parseVerseKey, type AyahSegment } from "@/lib/quran/segments";
import { tokenizeArabic } from "@/lib/utils";

/**
 * Qur'an words per alignment chunk. Word alignment is quadratic, so an hour of
 * recitation is aligned a few hundred words at a time.
 */
const CHUNK_MAX_WORDS = 400;

const LOW_CONFIDENCE = 0.5;

/** An ayah to align. `number` is its position among the ayahs aligned together. */
export interface AyahText {
  number: number;
  verseKey: string;
  arabic: string;
}

export async function loadSegment({ surah, fromAyah, toAyah }: AyahSegment): Promise<AyahText[]> {
  const verses = await getQuranText();
  return verses.flatMap(({ verseKey, arabic }) => {
    const ref = parseVerseKey(verseKey);
    return ref.surah === surah && ref.ayah >= fromAyah && ref.ayah <= toAyah
      ? [{ number: ref.ayah, verseKey, arabic }]
      : [];
  });
}

/** Per-ayah and per-word timings for consecutive ayahs, aligned chunk by chunk. */
function alignAyahs(
  ayahs: AyahText[],
  span: { wordStart: number; wordEnd: number; anchors?: RecitedRun["anchors"] },
  asrWords: AlignmentWord[],
  warnings: string[],
  spoken: SpokenWord[],
): VerseTiming[] {
  if (ayahs.length === 0) return [];
  const anchors =
    span.anchors ??
    anchorsIn(
      asrWords.map((w) => w.text),
      ayahs.map((a) => ({ verseKey: `1:${a.number}`, arabic: a.arabic })),
    );
  const run = { ...span, anchors, fromAyah: ayahs[0].number, toAyah: ayahs[ayahs.length - 1].number };
  const wordsPerAyah = new Map(ayahs.map((a) => [a.number, tokenizeArabic(a.arabic).length]));
  return chunkRun(run, wordsPerAyah, CHUNK_MAX_WORDS).flatMap((chunk) => {
    const chunkAyahs = ayahs.filter((a) => a.number >= chunk.fromAyah && a.number <= chunk.toAyah);
    const heard = asrWords.slice(chunk.wordStart, chunk.wordEnd + 1);
    spoken.push(...followReciter(chunkAyahs, heard));
    return deriveVerseBoundaries({ ayahs: chunkAyahs, asrWords: heard, warnings });
  });
}

/** Timings for one detected run of a surah. */
async function alignRun(
  run: RecitedRun,
  asrWords: AlignmentWord[],
  warnings: string[],
  spoken: SpokenWord[],
): Promise<RecitedPassage> {
  const { surah, fromAyah, toAyah } = run;
  return { surah, fromAyah, toAyah, verses: alignAyahs(await loadSegment(run), run, asrWords, warnings, spoken) };
}

/**
 * Timings for ayahs chosen by hand. Ayah numbers repeat across surahs (and when
 * the reciter repeats an ayah), so each ayah is numbered by its position while
 * timed as one sequence, then mapped back to its original segment.
 */
export function timeSegments(
  segments: AyahSegment[],
  texts: AyahText[][],
  timeAyahs: (ayahs: AyahText[]) => VerseTiming[],
): RecitedPassage[] {
  const segmentOfPos = new Map<number, number>();
  const flat: AyahText[] = [];
  texts.forEach((group, segIdx) => {
    for (const ayah of group) {
      const pos = flat.length + 1;
      segmentOfPos.set(pos, segIdx);
      flat.push({ ...ayah, number: pos });
    }
  });
  const bySegment: VerseTiming[][] = segments.map(() => []);
  for (const t of timeAyahs(flat)) {
    const segIdx = segmentOfPos.get(t.number) ?? 0;
    bySegment[segIdx].push({ ...t, number: parseVerseKey(t.verseKey).ayah });
  }
  return segments.map((segment, i) => ({
    ...segment,
    verses: bySegment[i],
  }));
}

function averageConfidence(words: AlignmentWord[]): number | null {
  const scored = words.filter((w) => typeof w.confidence === "number");
  if (scored.length === 0) return null;
  return scored.reduce((sum, w) => sum + (w.confidence ?? 0), 0) / scored.length;
}

export function transcriptionKeys(): TranscriptionKeys {
  return { openRouter: process.env.OPENROUTER_API_KEY, assemblyAi: process.env.ASSEMBLYAI_API_KEY };
}

/**
 * Transcribe a recitation and time its ayahs: the ones in `segments`, or
 * whichever are heard when that is null. Null when no ayahs are heard.
 */
export async function alignRecitation(
  pieces: AudioPiece[],
  segments: AyahSegment[] | null,
  keys: TranscriptionKeys,
): Promise<AlignmentResult | null> {
  const { words: asrWords, provider } = await transcribePieces(pieces, keys);
  const warnings: string[] = [];
  const spoken: SpokenWord[] = [];

  let passages: RecitedPassage[];
  if (segments === null) {
    const runs = findRecitedRuns(asrWords, await getPassageIndex());
    if (runs.length === 0) return null;
    const words = rejoinOpenings(asrWords, runs);
    passages = await Promise.all(runs.map((run) => alignRun(run, words, warnings, spoken)));
  } else {
    const texts = await Promise.all(segments.map(loadSegment));
    const whole = { wordStart: 0, wordEnd: asrWords.length - 1 };
    passages = timeSegments(segments, texts, (ayahs) => alignAyahs(ayahs, whole, asrWords, warnings, spoken));
  }
  const [primary] = passages;

  const confidence = averageConfidence(asrWords);
  if (confidence !== null && confidence < LOW_CONFIDENCE) {
    warnings.push(
      "Low transcription confidence. Review and adjust the detected timings before you continue.",
    );
  }
  if (asrWords.length === 0) {
    warnings.push(
      "No speech found in the audio. The timings are estimates, so review each one.",
    );
  }

  return {
    verses: primary.verses,
    passage: { surah: primary.surah, fromAyah: primary.fromAyah, toAyah: primary.toAyah },
    passages,
    provider,
    spoken: spoken.sort(([, , a], [, , b]) => a - b),
    raw: asrWords,
    // Chunks can repeat the same notice.
    warnings: warnings.length ? [...new Set(warnings)] : undefined,
  };
}
