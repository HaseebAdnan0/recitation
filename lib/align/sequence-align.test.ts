import { describe, it, expect } from "vitest";
import type { AlignmentWord } from "@/lib/types";
import {
  buildGoldWords,
  alignSequences,
  deriveVerseBoundaries,
  tokenScore,
} from "./sequence-align";

// Helper: extract matched (goldIndex -> asrIndex) pairs that actually matched.
function matchedPairs(
  result: Array<{ goldIndex: number; asrIndex: number | null }>,
): Array<[number, number]> {
  return result
    .filter((r) => r.asrIndex !== null)
    .map((r) => [r.goldIndex, r.asrIndex as number]);
}

describe("buildGoldWords", () => {
  it("tokenizes + tags each ayah word with its ayah number, in order", () => {
    const gold = buildGoldWords([
      { number: 1, arabic: "بِسْمِ ٱللَّهِ" },
      { number: 2, arabic: "ٱلْحَمْدُ لِلَّهِ" },
    ]);
    expect(gold).toHaveLength(4);
    expect(gold.map((g) => g.ayah)).toEqual([1, 1, 2, 2]);
    // Tokens are normalised (no diacritics).
    expect(gold[0].text).toBe("بسم");
    expect(gold[1].text).toBe("الله");
  });
});

describe("alignSequences", () => {
  it("aligns identical sequences 1:1", () => {
    const seq = ["alif", "ba", "ta", "tha"];
    const result = alignSequences(seq, seq);
    expect(result).toHaveLength(seq.length);
    expect(matchedPairs(result)).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
  });

  it("handles an inserted junk word in the ASR stream", () => {
    const gold = ["alif", "ba", "ta"];
    const asr = ["alif", "JUNK", "ba", "ta"];
    const result = alignSequences(asr, gold);
    // Every gold word still maps to its correct ASR index (junk is skipped).
    expect(result).toHaveLength(gold.length);
    expect(matchedPairs(result)).toEqual([
      [0, 0],
      [1, 2],
      [2, 3],
    ]);
  });

  it("handles a dropped word in the ASR stream", () => {
    const gold = ["alif", "ba", "ta", "tha"];
    const asr = ["alif", "ta", "tha"]; // "ba" was dropped
    const result = alignSequences(asr, gold);
    expect(result).toHaveLength(gold.length);
    // gold "ba" (index 1) has no ASR match.
    const ba = result.find((r) => r.goldIndex === 1);
    expect(ba?.asrIndex).toBeNull();
    // The rest line up.
    expect(matchedPairs(result)).toEqual([
      [0, 0],
      [2, 1],
      [3, 2],
    ]);
  });

  it("returns nulls for every gold word when ASR is empty", () => {
    const result = alignSequences([], ["a", "b"]);
    expect(result).toEqual([
      { goldIndex: 0, asrIndex: null },
      { goldIndex: 1, asrIndex: null },
    ]);
  });
});

describe("tokenScore", () => {
  it("accepts a fused or dropped conjunction and a one-letter slip", () => {
    expect(tokenScore("وقد", "قد")).toBeGreaterThan(0);
    expect(tokenScore("للسكاه", "للزكاه")).toBeGreaterThan(0);
    expect(tokenScore("للسكاه", "للزكاه")).toBeLessThan(tokenScore("للزكاه", "للزكاه"));
  });

  it("rejects short or clearly different words", () => {
    expect(tokenScore("من", "ما")).toBeLessThan(0);
    expect(tokenScore("كتاب", "رحمه")).toBeLessThan(0);
  });
});

describe("deriveVerseBoundaries", () => {
  const ayahs = [
    { number: 1, verseKey: "1:1", arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
    { number: 2, verseKey: "1:2", arabic: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ" },
    { number: 3, verseKey: "1:3", arabic: "ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
  ];

  it("starts an ayah at its first word, not the pause the ASR stretched that word over", () => {
    const goldWords = buildGoldWords(ayahs);
    // Every word takes its letters' usual time, except ayah 2's first word, which the
    // ASR stretched over a 3 s pause before the reciter actually said it.
    let clock = 0;
    const asrWords: AlignmentWord[] = goldWords.map((g, i) => {
      const spokenMs = g.text.length * 100;
      const stretched = i === 4;
      const startMs = clock;
      const endMs = startMs + (stretched ? 3000 : spokenMs);
      clock = endMs + (stretched ? 3000 : 0);
      return { text: g.text, startMs, endMs, confidence: 0.9 };
    });
    const pauseEndMs = asrWords[5].startMs;
    const verses = deriveVerseBoundaries({ ayahs, asrWords });
    expect(verses[1].startMs).toBeGreaterThan(pauseEndMs - 1500);
    expect(verses[1].startMs).toBeLessThan(pauseEndMs);
  });

  it("produces monotonic, non-overlapping per-ayah boundaries for a 3-ayah example", () => {
    // Build a clean ASR stream from the known words with synthetic timing.
    const goldWords = buildGoldWords(ayahs);
    const asrWords: AlignmentWord[] = goldWords.map((g, i) => ({
      text: g.text,
      startMs: i * 1000,
      endMs: i * 1000 + 800,
      confidence: 0.9,
    }));

    const verses = deriveVerseBoundaries({ ayahs, asrWords });
    expect(verses).toHaveLength(3);
    expect(verses.map((v) => v.number)).toEqual([1, 2, 3]);
    expect(verses.map((v) => v.verseKey)).toEqual(["1:1", "1:2", "1:3"]);

    // Each ayah: start < end.
    for (const v of verses) {
      expect(v.endMs).toBeGreaterThan(v.startMs);
    }
    // Monotonic + non-overlapping across ayahs.
    for (let i = 1; i < verses.length; i++) {
      expect(verses[i].startMs).toBeGreaterThanOrEqual(verses[i - 1].endMs);
    }
    // Ayah 1 starts at the first word.
    expect(verses[0].startMs).toBe(0);
  });

  it("stays monotonic when boundary words are unmatched (junk + drops)", () => {
    const goldWords = buildGoldWords(ayahs);
    // Drop the first word of ayah 2 and insert junk; keep timing increasing.
    const asrSource = goldWords
      .filter((_, i) => i !== 4) // drop one word
      .map((g, i) => ({ text: g.text, t: i }));
    asrSource.splice(2, 0, { text: "ضوضاء", t: -1 }); // junk near a boundary

    const asrWords: AlignmentWord[] = asrSource.map((s, i) => ({
      text: s.text,
      startMs: i * 500,
      endMs: i * 500 + 400,
      confidence: 0.7,
    }));

    const verses = deriveVerseBoundaries({ ayahs, asrWords });
    expect(verses).toHaveLength(3);
    for (const v of verses) {
      expect(v.endMs).toBeGreaterThan(v.startMs);
    }
    for (let i = 1; i < verses.length; i++) {
      expect(verses[i].startMs).toBeGreaterThanOrEqual(verses[i - 1].endMs);
    }
  });

  it("attaches per-word segments, filling a dropped word from its neighbours", () => {
    const goldWords = buildGoldWords(ayahs);
    const asrWords: AlignmentWord[] = goldWords
      .map((g, i) => ({ text: g.text, startMs: i * 1000, endMs: i * 1000 + 800 }))
      .filter((_, i) => i !== 1); // drop ayah 1, word 2

    const verses = deriveVerseBoundaries({ ayahs, asrWords });
    const first = verses[0].words!;
    expect(first.map(([position]) => position)).toEqual([1, 2, 3, 4]);
    expect(first[0]).toEqual([1, 0, 800]);
    // The dropped word sits between its neighbours.
    expect(first[1][1]).toBeGreaterThanOrEqual(800);
    expect(first[1][2]).toBeLessThanOrEqual(2000);
    for (const verse of verses) {
      for (const [, startMs, endMs] of verse.words!) {
        expect(startMs).toBeGreaterThanOrEqual(verse.startMs);
        expect(endMs).toBeLessThanOrEqual(verse.endMs + 1);
      }
    }
  });

  it("returns an empty array for no ayahs", () => {
    expect(deriveVerseBoundaries({ ayahs: [], asrWords: [] })).toEqual([]);
  });

  it("falls back gracefully when ASR is empty (no matches)", () => {
    const verses = deriveVerseBoundaries({ ayahs, asrWords: [] });
    expect(verses).toHaveLength(3);
    // Still monotonic (degenerate but valid).
    for (let i = 1; i < verses.length; i++) {
      expect(verses[i].startMs).toBeGreaterThanOrEqual(verses[i - 1].endMs);
    }
  });

  it("evenly spaces ayahs (not a collapse) when no ASR word matches any gold", () => {
    // Non-empty transcript that shares NO word with the gold text → zero matched
    // golds. Without the fallback, ayah 1 would span the whole clip and the rest
    // would collapse into 1ms slivers; instead we evenly space across the extent.
    const asrWords: AlignmentWord[] = [
      { text: "hello", startMs: 0, endMs: 900, confidence: 0.9 },
      { text: "world", startMs: 1000, endMs: 1900, confidence: 0.9 },
      { text: "foobar", startMs: 2000, endMs: 3000, confidence: 0.9 },
    ];
    const warnings: string[] = [];

    const verses = deriveVerseBoundaries({ ayahs, asrWords, warnings });
    expect(verses).toHaveLength(3);
    expect(verses.map((v) => v.verseKey)).toEqual(["1:1", "1:2", "1:3"]);

    // Evenly spaced across [asrStart=0, asrEnd=3000] → 1000ms per ayah.
    const span = 3000 - 0;
    const share = span / 3;
    expect(verses[0]).toMatchObject({ startMs: 0, endMs: Math.round(share) });
    expect(verses[1]).toMatchObject({
      startMs: Math.round(share),
      endMs: Math.round(2 * share),
    });
    expect(verses[2]).toMatchObject({
      startMs: Math.round(2 * share),
      endMs: Math.round(3 * share),
    });

    // No degenerate 1ms slivers: every ayah has a real, equal-ish duration.
    for (const v of verses) {
      expect(v.endMs - v.startMs).toBeGreaterThan(1);
    }
    // Monotonic + non-overlapping.
    for (let i = 1; i < verses.length; i++) {
      expect(verses[i].startMs).toBeGreaterThanOrEqual(verses[i - 1].endMs);
    }
    // The caller is warned that timings were estimated.
    expect(warnings).toContain("The speech did not line up with the ayah text, so the timings are estimates. Review them.");
  });

  it("starts an ayah before its matched words when the ASR dropped its first word", () => {
    const goldWords = buildGoldWords(ayahs);
    // Every word lasts 1s; the first word of ayah 2 (الحمد) was never heard.
    const dropped = goldWords.findIndex((g) => g.ayah === 2);
    const asrWords: AlignmentWord[] = goldWords
      .map((g, i) => ({ text: g.text, startMs: i * 1000, endMs: (i + 1) * 1000 }))
      .filter((_, i) => i !== dropped);
    const verses = deriveVerseBoundaries({ ayahs, asrWords });
    expect(verses[1].startMs).toBe(dropped * 1000);
    expect(verses[1].words?.[0]).toEqual([1, dropped * 1000, (dropped + 1) * 1000]);
  });

  describe("with a repeated passage", () => {
    const repeatAyahs = [
      { number: 1, verseKey: "9:1", arabic: "سمع بصر علم نور" },
      { number: 2, verseKey: "9:2", arabic: "هدى رحمة" },
    ];
    /** Words 1s long, back to back, from `startMs`. */
    const heard = (texts: string[], startMs: number) =>
      texts.map((text, i) => ({ text, startMs: startMs + i * 1000, endMs: startMs + (i + 1) * 1000 }));

    it("keeps an ayah out of a later repeat of other ayahs", () => {
      // The end of ayah 1 is misheard, then the reciter goes back over earlier ayahs.
      const asrWords = [
        ...heard(["سمع", "بصر", "خطا", "غلط"], 0),
        ...heard(["كتب", "قرا", "فهم", "درس", "حفظ", "كتب", "قرا", "فهم", "درس"], 4000),
        ...heard(["علم", "نور", "هدى", "رحمه"], 13000),
      ];
      const [first] = deriveVerseBoundaries({ ayahs: repeatAyahs, asrWords });
      expect(first.endMs).toBeLessThanOrEqual(4000);
    });

    it("keeps a reciter's repeat of part of the same ayah inside it", () => {
      const asrWords = [
        ...heard(["سمع", "بصر", "خطا", "غلط"], 0),
        ...heard(["سمع", "بصر", "سمع", "بصر", "سمع", "بصر", "سمع", "بصر", "سمع"], 4000),
        ...heard(["علم", "نور", "هدى", "رحمه"], 13000),
      ];
      const [first] = deriveVerseBoundaries({ ayahs: repeatAyahs, asrWords });
      expect(first.endMs).toBe(15000);
    });

    it("captures a full repeated ayah as two chronological timings", () => {
      const threeAyahs = [
        { number: 1, verseKey: "9:1", arabic: "سمع بصر علم نور" },
        { number: 2, verseKey: "9:2", arabic: "صبر شكر ذكر فكر" },
        { number: 3, verseKey: "9:3", arabic: "هدى رحمة بركة" },
      ];
      const asrWords = heard(
        [
          "سمع", "بصر", "علم", "نور",
          "صبر", "شكر", "ذكر", "فكر",
          "صبر", "شكر", "ذكر", "فكر",
          "هدى", "رحمه", "بركه",
        ],
        0,
      );
      const verses = deriveVerseBoundaries({ ayahs: threeAyahs, asrWords });
      expect(verses.map((v) => v.verseKey)).toEqual(["9:1", "9:2", "9:2", "9:3"]);
      expect(verses[0]).toMatchObject({ startMs: 0, endMs: 4000 });
      expect(verses[1]).toMatchObject({ startMs: 4000, endMs: 8000 });
      expect(verses[2]).toMatchObject({ startMs: 8000, endMs: 12000 });
      expect(verses[3]).toMatchObject({ startMs: 12000, endMs: 15000 });
      // Each rendition carries its own per-word timings inside its span.
      expect(verses[1].words?.[0]).toEqual([1, 4000, 5000]);
      expect(verses[2].words?.[0]).toEqual([1, 8000, 9000]);
    });

    it("captures an imam reciting 3 ayahs and rewinding back 3 ayahs", () => {
      const fourAyahs = [
        { number: 1, verseKey: "3:102", arabic: "كتب قرأ فهم درس" },
        { number: 2, verseKey: "3:103", arabic: "سمع بصر علم نور" },
        { number: 3, verseKey: "3:104", arabic: "صبر شكر ذكر فكر" },
        { number: 4, verseKey: "3:105", arabic: "هدى رحمة بركة خير" },
      ];
      const asrWords = heard(
        [
          "كتب", "قرا", "فهم", "درس",
          "سمع", "بصر", "علم", "نور",
          "صبر", "شكر", "ذكر", "فكر",
          // Imam rewinds back 3 ayahs to 3:102 and continues through 3:105
          "كتب", "قرا", "فهم", "درس",
          "سمع", "بصر", "علم", "نور",
          "صبر", "شكر", "ذكر", "فكر",
          "هدى", "رحمه", "بركه", "خير",
        ],
        0,
      );
      const verses = deriveVerseBoundaries({ ayahs: fourAyahs, asrWords });
      expect(verses.map((v) => v.verseKey)).toEqual([
        "3:102", "3:103", "3:104",
        "3:102", "3:103", "3:104",
        "3:105",
      ]);
      for (let i = 1; i < verses.length; i++) {
        expect(verses[i].startMs).toBeGreaterThanOrEqual(verses[i - 1].endMs);
      }
      expect(verses[2].endMs).toBe(12000);
      expect(verses[3].startMs).toBe(12000);
      expect(verses[6].endMs).toBe(28000);
    });
  });
});
