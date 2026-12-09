// ─────────────────────────────────────────────────────────────────────────
// Sequence alignment: map noisy ASR words onto the KNOWN ayah words to derive
// per-ayah audio boundaries. Pure + unit-testable (no I/O, no DOM).
//
// Strategy:
//   1. `buildGoldWords` — tokenize each known ayah's Arabic into normalised
//      words, tagging every token with its ayah number (in recitation order).
//   2. `alignSequences` — Needleman–Wunsch global alignment of the ASR tokens
//      against the gold tokens (match=+2, mismatch=-1, gap=-1). For each gold
//      index we get the matched ASR index (or null when it was a gap).
//   3. `deriveVerseBoundaries` — walk the gold→asr mapping per ayah, take the
//      first/last aligned ASR word's start/end, then interpolate/snap to keep
//      the resulting VerseTimings monotonic and non-overlapping.
// ─────────────────────────────────────────────────────────────────────────

import type { AlignmentWord, VerseTiming, WordSegment } from "@/lib/types";
import { normalizeArabic, tokenizeArabic } from "@/lib/utils";

/** A normalised known-ayah word tagged with the ayah it belongs to. */
export interface GoldWord {
  /** Normalised token (output of `normalizeArabic`). */
  text: string;
  /** Ayah number (within surah) this token belongs to. */
  ayah: number;
  /** 1-based word position within its ayah. */
  position: number;
}

/**
 * Tokenize each known ayah's Arabic and tag every token with its ayah number,
 * preserving recitation order. Empty tokens are dropped by `tokenizeArabic`.
 */
export function buildGoldWords(
  ayahs: { number: number; arabic: string }[],
): GoldWord[] {
  const out: GoldWord[] = [];
  for (const a of ayahs) {
    tokenizeArabic(a.arabic).forEach((text, index) => {
      out.push({ text, ayah: a.number, position: index + 1 });
    });
  }
  return out;
}

const MATCH = 2;
/** A close but inexact match scores lower, so exact pairings win ties. */
const NEAR_MATCH = 1;
const MISMATCH = -1;
const GAP = -1;

/** Conjunctions the ASR often fuses onto, or drops from, the next word. */
const CONJUNCTIONS = ["و", "ف"];
/** Tokens shorter than this must match exactly: one letter changes a short word. */
const MIN_FUZZY_LENGTH = 3;
/** Longer tokens may differ by one edit (للزكاه heard as للسكاه); two is a different word. */
const MAX_FUZZY_EDITS = 1;
/** A gap this long inside an ayah's matched words may mean it matched a repeat. */
const MAX_PAUSE_IN_AYAH_MS = 8000;
/** A word this many times longer than its letters need has absorbed a pause. */
const LONG_WORD_FACTOR = 3;
/** Room left before the next word for a moved word, as a multiple of its usual length. */
const SPOKEN_WORD_SLACK = 1.25;

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      current.push(Math.min(substitution, previous[j] + 1, current[j - 1] + 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * How well an ASR token matches a Qur'an token. Sung recitation is often
 * misheard by a letter or a fused و, and treating those as mismatches makes an
 * ayah start or end a whole word late or early.
 */
export function tokenScore(asr: string, gold: string): number {
  if (asr === gold) return MATCH;
  if (CONJUNCTIONS.some((c) => asr === c + gold || gold === c + asr)) return NEAR_MATCH;
  const shorter = Math.min(asr.length, gold.length);
  if (shorter < MIN_FUZZY_LENGTH) return MISMATCH;
  return editDistance(asr, gold) <= MAX_FUZZY_EDITS ? NEAR_MATCH : MISMATCH;
}

type Move = "diag" | "up" | "left";

/**
 * Needleman–Wunsch global alignment over already-normalised tokens. Returns,
 * for each gold index, the matched ASR index (or `null` when that gold token
 * aligned to a gap). ASR-only insertions are simply not represented in the
 * output (they don't map to any gold word).
 */
export function alignSequences(
  asr: string[],
  gold: string[],
): Array<{ goldIndex: number; asrIndex: number | null }> {
  const n = gold.length;
  const m = asr.length;

  // Trivial cases.
  if (n === 0) return [];
  if (m === 0) {
    return gold.map((_, goldIndex) => ({ goldIndex, asrIndex: null }));
  }

  // score[i][j] = best score aligning gold[0..i) with asr[0..j).
  // trace[i][j] = the move that produced score[i][j].
  const score: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  const trace: Move[][] = Array.from({ length: n + 1 }, () =>
    new Array<Move>(m + 1).fill("diag"),
  );

  for (let i = 1; i <= n; i++) {
    score[i][0] = i * GAP;
    trace[i][0] = "up";
  }
  for (let j = 1; j <= m; j++) {
    score[0][j] = j * GAP;
    trace[0][j] = "left";
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = score[i - 1][j - 1] + tokenScore(asr[j - 1], gold[i - 1]);
      const up = score[i - 1][j] + GAP; // gold consumed, asr gap
      const left = score[i][j - 1] + GAP; // asr consumed, gold gap

      let best = diag;
      let move: Move = "diag";
      if (up > best) {
        best = up;
        move = "up";
      }
      if (left > best) {
        best = left;
        move = "left";
      }
      score[i][j] = best;
      trace[i][j] = move;
    }
  }

  // Backtrack from (n, m).
  const result: Array<{ goldIndex: number; asrIndex: number | null }> = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && trace[i][j] === "diag") {
      const matched = tokenScore(asr[j - 1], gold[i - 1]) > 0;
      result.push({ goldIndex: i - 1, asrIndex: matched ? j - 1 : null });
      i--;
      j--;
    } else if (i > 0 && (j === 0 || trace[i][j] === "up")) {
      // gold[i-1] aligned to a gap.
      result.push({ goldIndex: i - 1, asrIndex: null });
      i--;
    } else {
      // asr[j-1] aligned to a gap → an ASR-only insertion; not emitted.
      j--;
    }
  }

  result.reverse();
  return result;
}

/**
 * Derive per-ayah [startMs, endMs] from an alignment of ASR words to the known
 * ayah words. Robust to unmatched boundary words: missing starts snap to the
 * previous ayah's end (or are interpolated), and the whole sequence is forced
 * monotonic + non-overlapping.
 */
export function deriveVerseBoundaries(input: {
  ayahs: { number: number; verseKey: string; arabic: string }[];
  asrWords: AlignmentWord[];
  /**
   * Optional sink for non-fatal notices. When the ASR transcript shares no
   * words with the gold text (so timings had to be estimated), a warning is
   * pushed here for the caller to surface to the user.
   */
  warnings?: string[];
}): VerseTiming[] {
  const { ayahs, asrWords, warnings } = input;
  if (ayahs.length === 0) return [];

  const gold = buildGoldWords(ayahs);
  const goldTokens = gold.map((g) => g.text);
  const asrTokens = asrWords.map((w) => normalizeArabic(w.text));

  const alignment = alignSequences(asrTokens, goldTokens);

  // For each gold index, the matched ASR index (or null).
  const matchByGold = new Map<number, number | null>();
  for (const { goldIndex, asrIndex } of alignment) {
    matchByGold.set(goldIndex, asrIndex);
  }
  dropMatchesFromOtherRenditions(gold, matchByGold, asrWords);

  // Overall span anchors (fall back to the ASR extent, then to 0).
  const asrStart = asrWords.length ? asrWords[0].startMs : 0;
  const asrEnd = asrWords.length ? asrWords[asrWords.length - 1].endMs : 0;

  // ── Degenerate case: a non-empty transcript whose words match NO gold word. ──
  // Every raw start/end would stay null, and the fill/monotonic passes would
  // collapse the result (ayah 1 spans the whole clip, the rest become 1ms
  // slivers). Detect "zero matched golds" and instead evenly space the ayahs
  // across the ASR extent — the same formula as the mock/even path.
  const anyMatched = Array.from(matchByGold.values()).some((v) => v !== null);
  if (asrWords.length > 0 && !anyMatched) {
    warnings?.push("The speech did not line up with the ayah text, so the timings are estimates. Review them.");
    const span = asrEnd - asrStart;
    const share = span / ayahs.length;
    return ayahs.map((a, i) => ({
      verseKey: a.verseKey,
      number: a.number,
      startMs: Math.round(asrStart + i * share),
      endMs: Math.round(asrStart + (i + 1) * share),
    }));
  }

  // Collect first/last matched ASR times per ayah.
  interface Raw {
    number: number;
    verseKey: string;
    startMs: number | null;
    endMs: number | null;
  }
  const byAyah = new Map<number, Raw>();
  for (const a of ayahs) {
    byAyah.set(a.number, {
      number: a.number,
      verseKey: a.verseKey,
      startMs: null,
      endMs: null,
    });
  }

  const msPerLetter = medianMsPerLetter(asrWords);
  for (let gi = 0; gi < gold.length; gi++) {
    const ayahNum = gold[gi].ayah;
    const asrIndex = matchByGold.get(gi);
    if (asrIndex === null || asrIndex === undefined) continue;
    const word = asrWords[asrIndex];
    if (!word) continue;
    const raw = byAyah.get(ayahNum);
    if (!raw) continue;
    const startMs = spokenStartMs(asrWords, asrIndex, msPerLetter);
    if (raw.startMs === null || startMs < raw.startMs) {
      raw.startMs = startMs;
    }
    if (raw.endMs === null || word.endMs > raw.endMs) {
      raw.endMs = word.endMs;
    }
  }

  // Ordered raw timings (in ayah order as supplied).
  const raws: Raw[] = ayahs.map((a) => byAyah.get(a.number)!);
  stretchOverMissedEdgeWords(raws, gold, matchByGold, asrWords);

  // ── Fill missing starts/ends by interpolation between known anchors. ──
  // First pass: establish a start for every ayah.
  for (let i = 0; i < raws.length; i++) {
    if (raws[i].startMs !== null) continue;
    // Find previous known end/start to snap to.
    let prevAnchor: number | null = null;
    for (let k = i - 1; k >= 0; k--) {
      if (raws[k].endMs !== null) {
        prevAnchor = raws[k].endMs;
        break;
      }
      if (raws[k].startMs !== null) {
        prevAnchor = raws[k].startMs;
        break;
      }
    }
    // Find next known start to interpolate toward.
    let nextAnchor: number | null = null;
    let nextDist = 0;
    for (let k = i + 1; k < raws.length; k++) {
      nextDist++;
      if (raws[k].startMs !== null) {
        nextAnchor = raws[k].startMs;
        break;
      }
      if (raws[k].endMs !== null) {
        nextAnchor = raws[k].endMs;
        break;
      }
    }
    const lo = prevAnchor ?? asrStart;
    const hi = nextAnchor ?? asrEnd;
    if (nextAnchor !== null && nextDist > 0 && hi > lo) {
      // Interpolate the gap evenly across the unknown ayahs before nextAnchor.
      raws[i].startMs = Math.round(lo + (hi - lo) * (1 / (nextDist + 1)));
    } else {
      raws[i].startMs = lo;
    }
  }

  // Second pass: establish an end for every ayah (default = next ayah's start).
  for (let i = 0; i < raws.length; i++) {
    if (raws[i].endMs !== null) continue;
    let nextStart: number | null = null;
    for (let k = i + 1; k < raws.length; k++) {
      if (raws[k].startMs !== null) {
        nextStart = raws[k].startMs;
        break;
      }
    }
    raws[i].endMs = nextStart ?? asrEnd;
  }

  // ── Force monotonic, non-overlapping, strictly increasing within an ayah. ──
  const verses: VerseTiming[] = [];
  let cursor = raws.length ? Math.min(raws[0].startMs!, asrStart) : asrStart;
  for (let i = 0; i < raws.length; i++) {
    const r = raws[i];
    const start = Math.max(r.startMs!, cursor);
    let end = Math.max(r.endMs!, start + 1);
    // Don't let this ayah swallow the next one's start if we know it.
    const nextStart =
      i + 1 < raws.length && raws[i + 1].startMs !== null
        ? raws[i + 1].startMs!
        : null;
    if (nextStart !== null && end > nextStart && nextStart > start) {
      end = nextStart;
    }
    verses.push({
      verseKey: r.verseKey,
      number: r.number,
      startMs: Math.round(start),
      endMs: Math.round(end),
    });
    cursor = end;
  }

  return attachWordSegments(verses, gold, (goldIndex) => {
    const asrIndex = matchByGold.get(goldIndex);
    return asrIndex === null || asrIndex === undefined ? undefined : asrWords[asrIndex];
  });
}

/**
 * Keep each ayah's matches within one rendition. A long stretch between two
 * of its matched words, filled mostly with other ayahs' words, means part of
 * it matched a repeat of the passage: split there and unmatch every cluster
 * but the largest. A stretch of the ayah's own words is the reciter repeating
 * part of it, and stays inside it.
 */
function dropMatchesFromOtherRenditions(
  gold: GoldWord[],
  matchByGold: Map<number, number | null>,
  asrWords: AlignmentWord[],
): void {
  const asrTokens = asrWords.map((w) => normalizeArabic(w.text));
  const ayahTokens = new Map<number, string[]>();
  for (const g of gold) ayahTokens.set(g.ayah, [...(ayahTokens.get(g.ayah) ?? []), g.text]);
  const isOwnWord = (ayah: number, token: string) =>
    ayahTokens.get(ayah)!.some((own) => tokenScore(token, own) > 0);

  const clustersByAyah = new Map<number, number[][]>();
  gold.forEach((g, goldIndex) => {
    const asrIndex = matchByGold.get(goldIndex);
    if (asrIndex == null) return;
    const clusters = clustersByAyah.get(g.ayah) ?? [];
    const current = clusters[clusters.length - 1];
    if (!current) {
      clustersByAyah.set(g.ayah, [[goldIndex]]);
      return;
    }
    const previousAsr = matchByGold.get(current[current.length - 1])!;
    const pause = asrWords[asrIndex].startMs - asrWords[previousAsr].endMs;
    const between = asrTokens.slice(previousAsr + 1, asrIndex);
    const foreign = between.filter((token) => !isOwnWord(g.ayah, token)).length;
    if (pause > MAX_PAUSE_IN_AYAH_MS && foreign * 2 > between.length) clusters.push([goldIndex]);
    else current.push(goldIndex);
  });
  for (const clusters of clustersByAyah.values()) {
    if (clusters.length < 2) continue;
    const kept = clusters.reduce((best, c) => (c.length > best.length ? c : best));
    for (const cluster of clusters) {
      if (cluster !== kept) cluster.forEach((goldIndex) => matchByGold.set(goldIndex, null));
    }
  }
}

/** Unmatched words at the start and end of each ayah, keyed by ayah number. */
function missedEdgeWords(
  gold: GoldWord[],
  matchByGold: Map<number, number | null>,
): Map<number, { leading: number; trailing: number }> {
  const byAyah = new Map<number, boolean[]>();
  gold.forEach((g, goldIndex) => {
    const matched = matchByGold.get(goldIndex) != null;
    byAyah.set(g.ayah, [...(byAyah.get(g.ayah) ?? []), matched]);
  });
  const result = new Map<number, { leading: number; trailing: number }>();
  for (const [ayah, matched] of byAyah) {
    const leading = matched.indexOf(true);
    if (leading === -1) continue;
    result.set(ayah, { leading, trailing: matched.length - 1 - matched.lastIndexOf(true) });
  }
  return result;
}

function medianMsPerLetter(words: AlignmentWord[]): number {
  const rates = words
    .map((w) => (w.endMs - w.startMs) / Math.max(1, normalizeArabic(w.text).length))
    .sort((a, b) => a - b);
  return rates.length ? rates[Math.floor(rates.length / 2)] : 0;
}

/**
 * When the reciter pauses before an ayah, the ASR stretches the ayah's first
 * word back over the pause (up to its 3 s cap), so the ayah would start in the
 * silence or the previous recitation. A word far longer than its letters need
 * is moved up against the word after it.
 */
function spokenStartMs(asrWords: AlignmentWord[], index: number, msPerLetter: number): number {
  const word = asrWords[index];
  const expectedMs = normalizeArabic(word.text).length * msPerLetter;
  if (expectedMs <= 0 || word.endMs - word.startMs <= LONG_WORD_FACTOR * expectedMs) return word.startMs;
  const anchorMs = asrWords[index + 1]?.startMs ?? word.endMs;
  return Math.max(word.startMs, Math.round(anchorMs - expectedMs * SPOKEN_WORD_SLACK));
}

function medianWordMs(words: AlignmentWord[]): number {
  const durations = words.map((w) => w.endMs - w.startMs).sort((a, b) => a - b);
  return durations.length ? durations[Math.floor(durations.length / 2)] : 0;
}

/**
 * When the ASR drops an ayah's first or last words, its matched words begin
 * late or end early. Stretch the ayah over the typical length of the missing
 * words, without reaching into a neighbouring ayah's matched words.
 */
function stretchOverMissedEdgeWords(
  raws: Array<{ number: number; startMs: number | null; endMs: number | null }>,
  gold: GoldWord[],
  matchByGold: Map<number, number | null>,
  asrWords: AlignmentWord[],
): void {
  const missed = missedEdgeWords(gold, matchByGold);
  const wordMs = medianWordMs(asrWords);
  const original = raws.map((r) => ({ startMs: r.startMs, endMs: r.endMs }));
  raws.forEach((raw, i) => {
    const edges = missed.get(raw.number);
    if (!edges || raw.startMs === null || raw.endMs === null) return;
    const previousEnd = original[i - 1]?.endMs ?? null;
    const nextStart = original[i + 1]?.startMs ?? null;
    if (edges.leading > 0) {
      const earliest = previousEnd ?? asrWords[0]?.startMs ?? raw.startMs;
      raw.startMs = Math.max(earliest, raw.startMs - edges.leading * wordMs);
    }
    if (edges.trailing > 0) {
      const latest = nextStart ?? asrWords[asrWords.length - 1]?.endMs ?? raw.endMs;
      raw.endMs = Math.min(latest, raw.endMs + edges.trailing * wordMs);
    }
  });
}

/**
 * Give every ayah per-word segments from the matched ASR words. Unmatched
 * words share the gap between their matched neighbours (or the ayah edges)
 * evenly, and every segment stays inside its ayah's final span.
 */
export function attachWordSegments(
  verses: VerseTiming[],
  gold: GoldWord[],
  matchedWord: (goldIndex: number) => AlignmentWord | undefined,
): VerseTiming[] {
  return verses.map((verse) => {
    const tokens = gold
      .map((g, goldIndex) => ({ g, goldIndex }))
      .filter(({ g }) => g.ayah === verse.number);
    if (tokens.length === 0) return verse;

    const clampToVerse = (ms: number) => Math.min(Math.max(ms, verse.startMs), verse.endMs);
    const spans: Array<{ startMs: number; endMs: number } | null> = tokens.map(({ goldIndex }) => {
      const word = matchedWord(goldIndex);
      return word ? { startMs: clampToVerse(word.startMs), endMs: clampToVerse(word.endMs) } : null;
    });

    for (let i = 0; i < spans.length; ) {
      if (spans[i]) {
        i++;
        continue;
      }
      let j = i;
      while (j < spans.length && !spans[j]) j++;
      const left = i > 0 ? spans[i - 1]!.endMs : verse.startMs;
      const right = Math.max(left, j < spans.length ? spans[j]!.startMs : verse.endMs);
      const step = (right - left) / (j - i);
      for (let k = i; k < j; k++) {
        spans[k] = { startMs: left + step * (k - i), endMs: left + step * (k - i + 1) };
      }
      i = j;
    }

    let previousStart = verse.startMs;
    const words: WordSegment[] = tokens.map(({ g }, index) => {
      const startMs = Math.max(spans[index]!.startMs, previousStart);
      const endMs = Math.max(spans[index]!.endMs, startMs + 1);
      previousStart = startMs;
      return [g.position, Math.round(startMs), Math.round(endMs)];
    });
    return { ...verse, words };
  });
}
