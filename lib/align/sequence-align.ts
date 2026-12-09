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
/**
 * Penalty to jump from the end of an ayah back to the start of the same or an
 * earlier ayah. Large enough that partial repeats inside one ayah stay inside
 * that ayah, small enough that repeating a full ayah (2+ words) or rewinding
 * several ayahs wins over skipping the repeated ASR words.
 */
const REPEAT_JUMP_PENALTY = -5;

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

interface AlignedStep {
  goldIndex: number;
  asrIndex: number | null;
  /** True when the aligner jumped back from an ayah end to restart an ayah. */
  isRepeatStart?: boolean;
}

interface AyahOccurrence {
  ayah: number;
  verseKey: string;
  /** Gold words belonging to this ayah. */
  goldWords: GoldWord[];
  /** For each local word index (0..goldWords.length - 1), matched ASR index or null. */
  matchByWord: Map<number, number | null>;
}

/**
 * Repeat-aware sequence alignment: like Needleman–Wunsch, plus a transition
 * from any ayah's end back to the start of the same or an earlier ayah.
 * Captures both single-ayah repeats (A1, A2, A2, A3) and multi-ayah rewinds
 * (A1, A2, A3, A1, A2, A3, A4) in chronological recording order.
 */
export function alignSequenceWithRepeats(
  asr: string[],
  gold: GoldWord[],
): AlignedStep[] {
  const n = gold.length;
  const m = asr.length;
  if (n === 0) return [];
  if (m === 0) {
    return gold.map((_, goldIndex) => ({ goldIndex, asrIndex: null }));
  }

  // Locate each ayah's [start, end] span in `gold`.
  const ayahSpans: Array<{ ayah: number; start: number; end: number }> = [];
  for (let i = 0; i < n; i++) {
    const last = ayahSpans[ayahSpans.length - 1];
    if (last && last.ayah === gold[i].ayah) {
      last.end = i;
    } else {
      ayahSpans.push({ ayah: gold[i].ayah, start: i, end: i });
    }
  }
  const startToSpan = new Map<number, number>();
  ayahSpans.forEach((span, idx) => startToSpan.set(span.start, idx));

  const cols = n + 1;
  // Flat typed arrays keep memory tiny and GC-free.
  const score = new Int32Array((m + 1) * cols);
  // 0 = diag, 1 = up (gold gap), 2 = left (asr gap), 3 = repeat jump
  const move = new Uint8Array((m + 1) * cols);
  const jumpFrom = new Int32Array((m + 1) * cols);

  for (let i = 1; i <= n; i++) {
    score[i] = i * GAP;
    move[i] = 1;
  }
  for (let j = 1; j <= m; j++) {
    score[j * cols] = j * GAP;
    move[j * cols] = 2;
  }

  for (let j = 1; j <= m; j++) {
    const row = j * cols;
    const prevRow = (j - 1) * cols;
    const asrTok = asr[j - 1];

    // Precompute suffix maximum of previous-row scores at ayah ends so repeat
    // jumps run in O(1) per ayah start instead of O(K).
    const spanCount = ayahSpans.length;
    const suffixBestScore = new Int32Array(spanCount);
    const suffixBestEnd = new Int32Array(spanCount);
    for (let s = spanCount - 1; s >= 0; s--) {
      const endPos = ayahSpans[s].end + 1;
      const val = score[prevRow + endPos];
      if (s === spanCount - 1 || val >= suffixBestScore[s + 1]) {
        suffixBestScore[s] = val;
        suffixBestEnd[s] = endPos;
      } else {
        suffixBestScore[s] = suffixBestScore[s + 1];
        suffixBestEnd[s] = suffixBestEnd[s + 1];
      }
    }

    for (let i = 1; i <= n; i++) {
      const tokScore = tokenScore(asrTok, gold[i - 1].text);
      let best = score[prevRow + (i - 1)] + tokScore;
      let bestMove = 0;
      let bestJump = 0;

      const up = score[row + (i - 1)] + GAP;
      if (up > best) {
        best = up;
        bestMove = 1;
      }
      const left = score[prevRow + i] + GAP;
      if (left > best) {
        best = left;
        bestMove = 2;
      }

      // Repeat jump: only into the first token of an ayah, from the end of the
      // same or any later ayah in the previous ASR column.
      const spanIdx = startToSpan.get(i - 1);
      if (spanIdx !== undefined) {
        const jumpScore = suffixBestScore[spanIdx] + REPEAT_JUMP_PENALTY + tokScore;
        if (jumpScore > best) {
          best = jumpScore;
          bestMove = 3;
          bestJump = suffixBestEnd[spanIdx];
        }
      }

      score[row + i] = best;
      move[row + i] = bestMove;
      jumpFrom[row + i] = bestJump;
    }
  }

  // Backtrack from (m, n).
  const result: AlignedStep[] = [];
  let j = m;
  let i = n;
  while (j > 0 || i > 0) {
    const idx = j * cols + i;
    const mv = move[idx];
    if (mv === 3 && j > 0 && i > 0) {
      const matched = tokenScore(asr[j - 1], gold[i - 1].text) > 0;
      result.push({ goldIndex: i - 1, asrIndex: matched ? j - 1 : null, isRepeatStart: true });
      i = jumpFrom[idx];
      j--;
    } else if (mv === 0 && j > 0 && i > 0) {
      const matched = tokenScore(asr[j - 1], gold[i - 1].text) > 0;
      result.push({ goldIndex: i - 1, asrIndex: matched ? j - 1 : null });
      i--;
      j--;
    } else if (i > 0 && (j === 0 || mv === 1)) {
      result.push({ goldIndex: i - 1, asrIndex: null });
      i--;
    } else {
      j--;
    }
  }

  result.reverse();
  return result;
}

/**
 * Group chronological aligned steps into per-ayah occurrences, splitting
 * whenever the aligner moves to a different ayah or starts a repeated rendition.
 */
function buildOccurrences(
  ayahs: { number: number; verseKey: string; arabic: string }[],
  gold: GoldWord[],
  steps: AlignedStep[],
): AyahOccurrence[] {
  const verseKeyByAyah = new Map(ayahs.map((a) => [a.number, a.verseKey]));
  const wordsByAyah = new Map<number, GoldWord[]>();
  for (const g of gold) {
    const list = wordsByAyah.get(g.ayah) ?? [];
    list.push(g);
    wordsByAyah.set(g.ayah, list);
  }

  const occurrences: AyahOccurrence[] = [];
  let current: AyahOccurrence | null = null;
  let prevPosition = 0;

  for (const step of steps) {
    const g = gold[step.goldIndex];
    const startsNew =
      !current ||
      current.ayah !== g.ayah ||
      step.isRepeatStart ||
      g.position <= prevPosition;
    if (startsNew) {
      const goldWords = wordsByAyah.get(g.ayah) ?? [];
      current = {
        ayah: g.ayah,
        verseKey: verseKeyByAyah.get(g.ayah) ?? String(g.ayah),
        goldWords,
        matchByWord: new Map(),
      };
      occurrences.push(current);
    }
    const wordIdx = g.position - 1;
    if (!current!.matchByWord.has(wordIdx) || step.asrIndex !== null) {
      current!.matchByWord.set(wordIdx, step.asrIndex);
    }
    prevPosition = g.position;
  }

  // When consecutive occurrences are the same ayah and the earlier one only
  // matched a partial opening (the reciter restarted partway through an ayah
  // before finishing it), merge them into one occurrence instead of splitting.
  const merged: AyahOccurrence[] = [];
  for (const occ of occurrences) {
    const prev = merged[merged.length - 1];
    if (prev && prev.ayah === occ.ayah && !isCompleteRendition(prev)) {
      for (const [wi, asrIdx] of occ.matchByWord) {
        if (asrIdx !== null) {
          const existing = prev.matchByWord.get(wi);
          // Keep the earliest start for opening words, latest end for closing words.
          if (existing === null || existing === undefined || wi > 0) {
            prev.matchByWord.set(wi, asrIdx);
          }
        }
      }
      continue;
    }
    merged.push(occ);
  }

  // Drop spurious duplicate occurrences that matched fewer than 2 words (for
  // multi-word ayahs), while always preserving at least one occurrence per ayah.
  const countByAyah = new Map<number, number>();
  for (const occ of merged) {
    countByAyah.set(occ.ayah, (countByAyah.get(occ.ayah) ?? 0) + 1);
  }
  const kept: AyahOccurrence[] = [];
  const remainingByAyah = new Map(countByAyah);
  for (const occ of merged) {
    const totalCount = countByAyah.get(occ.ayah) ?? 1;
    if (totalCount === 1) {
      kept.push(occ);
      continue;
    }
    const matched = matchedWordCount(occ);
    const minNeeded = Math.min(2, occ.goldWords.length);
    const remaining = remainingByAyah.get(occ.ayah) ?? 1;
    if (matched >= minNeeded || remaining <= 1) {
      kept.push(occ);
    } else {
      remainingByAyah.set(occ.ayah, remaining - 1);
    }
  }
  return kept;
}

function matchedWordCount(occ: AyahOccurrence): number {
  let count = 0;
  for (const v of occ.matchByWord.values()) {
    if (v !== null) count++;
  }
  return count;
}

/** True when an occurrence covers enough of the ayah (including past its midpoint) to stand as a full rendition. */
function isCompleteRendition(occ: AyahOccurrence): boolean {
  const total = occ.goldWords.length;
  if (total <= 2) return matchedWordCount(occ) >= total;
  let matched = 0;
  let lastMatched = -1;
  for (let wi = 0; wi < total; wi++) {
    if (occ.matchByWord.get(wi) != null) {
      matched++;
      lastMatched = wi;
    }
  }
  return matched / total >= 0.6 && lastMatched >= Math.floor(total / 2);
}

/**
 * Derive per-ayah [startMs, endMs] from an alignment of ASR words to the known
 * ayah words. Robust to unmatched boundary words and repeated ayahs/passages:
 * repeated renditions become separate chronological VerseTiming entries, and
 * the whole sequence is forced monotonic + non-overlapping.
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
  const asrTokens = asrWords.map((w) => normalizeArabic(w.text));

  const steps = alignSequenceWithRepeats(asrTokens, gold);
  const occurrences = buildOccurrences(ayahs, gold, steps);
  dropMatchesFromOtherRenditions(occurrences, asrWords);

  // Overall span anchors (fall back to the ASR extent, then to 0).
  const asrStart = asrWords.length ? asrWords[0].startMs : 0;
  const asrEnd = asrWords.length ? asrWords[asrWords.length - 1].endMs : 0;

  // ── Degenerate case: a non-empty transcript whose words match NO gold word. ──
  const anyMatched = occurrences.some((occ) =>
    Array.from(occ.matchByWord.values()).some((v) => v !== null),
  );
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

  interface Raw {
    number: number;
    verseKey: string;
    startMs: number | null;
    endMs: number | null;
  }
  const msPerLetter = medianMsPerLetter(asrWords);
  const raws: Raw[] = occurrences.map((occ) => {
    let startMs: number | null = null;
    let endMs: number | null = null;
    for (let wi = 0; wi < occ.goldWords.length; wi++) {
      const asrIndex = occ.matchByWord.get(wi);
      if (asrIndex === null || asrIndex === undefined) continue;
      const word = asrWords[asrIndex];
      if (!word) continue;
      const spokenStart = spokenStartMs(asrWords, asrIndex, msPerLetter);
      if (startMs === null || spokenStart < startMs) startMs = spokenStart;
      if (endMs === null || word.endMs > endMs) endMs = word.endMs;
    }
    return { number: occ.ayah, verseKey: occ.verseKey, startMs, endMs };
  });

  stretchOverMissedEdgeWords(raws, occurrences, asrWords);

  // ── Fill missing starts/ends by interpolation between known anchors. ──
  for (let i = 0; i < raws.length; i++) {
    if (raws[i].startMs !== null) continue;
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
      raws[i].startMs = Math.round(lo + (hi - lo) * (1 / (nextDist + 1)));
    } else {
      raws[i].startMs = lo;
    }
  }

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

  return attachOccurrenceWordSegments(verses, occurrences, asrWords);
}

/**
 * Keep each ayah occurrence's matches within one rendition. A long stretch
 * between two matched words, filled mostly with other ayahs' words, means part
 * of it leaked into another passage: split there and keep the largest cluster.
 * A stretch of the ayah's own words is the reciter repeating part of it, and
 * stays inside it.
 */
function dropMatchesFromOtherRenditions(
  occurrences: AyahOccurrence[],
  asrWords: AlignmentWord[],
): void {
  const asrTokens = asrWords.map((w) => normalizeArabic(w.text));

  for (const occ of occurrences) {
    const ownTexts = occ.goldWords.map((g) => g.text);
    const isOwnWord = (token: string) => ownTexts.some((own) => tokenScore(token, own) > 0);
    const clusters: number[][] = [];

    for (let wi = 0; wi < occ.goldWords.length; wi++) {
      const asrIndex = occ.matchByWord.get(wi);
      if (asrIndex == null) continue;
      const current = clusters[clusters.length - 1];
      if (!current) {
        clusters.push([wi]);
        continue;
      }
      const previousAsr = occ.matchByWord.get(current[current.length - 1])!;
      const pause = asrWords[asrIndex].startMs - asrWords[previousAsr].endMs;
      const between = asrTokens.slice(previousAsr + 1, asrIndex);
      const foreign = between.filter((token) => !isOwnWord(token)).length;
      if (pause > MAX_PAUSE_IN_AYAH_MS && foreign * 2 > between.length) clusters.push([wi]);
      else current.push(wi);
    }

    if (clusters.length < 2) continue;
    const kept = clusters.reduce((best, c) => (c.length > best.length ? c : best));
    for (const cluster of clusters) {
      if (cluster !== kept) cluster.forEach((wi) => occ.matchByWord.set(wi, null));
    }
  }
}

/** Unmatched words at the start and end of one occurrence. */
function missedEdgeWordsFor(occ: AyahOccurrence): { leading: number; trailing: number } | null {
  const matched = occ.goldWords.map((_, wi) => occ.matchByWord.get(wi) != null);
  const leading = matched.indexOf(true);
  if (leading === -1) return null;
  return { leading, trailing: matched.length - 1 - matched.lastIndexOf(true) };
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
  occurrences: AyahOccurrence[],
  asrWords: AlignmentWord[],
): void {
  const wordMs = medianWordMs(asrWords);
  const original = raws.map((r) => ({ startMs: r.startMs, endMs: r.endMs }));
  raws.forEach((raw, i) => {
    const edges = missedEdgeWordsFor(occurrences[i]);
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

function attachOccurrenceWordSegments(
  verses: VerseTiming[],
  occurrences: AyahOccurrence[],
  asrWords: AlignmentWord[],
): VerseTiming[] {
  return verses.map((verse, idx) => {
    const occ = occurrences[idx];
    if (!occ || occ.goldWords.length === 0) return verse;
    return attachWordsForOne(verse, occ.goldWords, (wi) => {
      const asrIndex = occ.matchByWord.get(wi);
      return asrIndex === null || asrIndex === undefined ? undefined : asrWords[asrIndex];
    });
  });
}

function attachWordsForOne(
  verse: VerseTiming,
  tokens: GoldWord[],
  matchedWord: (wordIndex: number) => AlignmentWord | undefined,
): VerseTiming {
  const clampToVerse = (ms: number) => Math.min(Math.max(ms, verse.startMs), verse.endMs);
  const spans: Array<{ startMs: number; endMs: number } | null> = tokens.map((_, wi) => {
    const word = matchedWord(wi);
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
  const words: WordSegment[] = tokens.map((g, index) => {
    const startMs = Math.max(spans[index]!.startMs, previousStart);
    const endMs = Math.max(spans[index]!.endMs, startMs + 1);
    previousStart = startMs;
    return [g.position, Math.round(startMs), Math.round(endMs)];
  });
  return { ...verse, words };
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
    const indexed = gold
      .map((g, goldIndex) => ({ g, goldIndex }))
      .filter(({ g }) => g.ayah === verse.number);
    if (indexed.length === 0) return verse;
    return attachWordsForOne(
      verse,
      indexed.map(({ g }) => g),
      (wi) => matchedWord(indexed[wi].goldIndex),
    );
  });
}
