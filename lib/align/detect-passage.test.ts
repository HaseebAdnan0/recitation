import { describe, it, expect } from "vitest";
import { anchorsIn, buildPassageIndex, chunkRun, findRecitedRuns, rejoinOpenings, type VerseText } from "./detect-passage";

// Al-Fatihah plus Al-Ikhlas: the Bismillah and "الرحمن الرحيم" repeat, so
// detection has to lean on the phrases unique to each surah.
const verses: VerseText[] = [
  { verseKey: "1:1", arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
  { verseKey: "1:2", arabic: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ" },
  { verseKey: "1:3", arabic: "ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
  { verseKey: "1:4", arabic: "مَٰلِكِ يَوْمِ ٱلدِّينِ" },
  { verseKey: "1:5", arabic: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ" },
  { verseKey: "1:6", arabic: "ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ" },
  { verseKey: "112:1", arabic: "قُلْ هُوَ ٱللَّهُ أَحَدٌ" },
  { verseKey: "112:2", arabic: "ٱللَّهُ ٱلصَّمَدُ" },
  { verseKey: "112:3", arabic: "لَمْ يَلِدْ وَلَمْ يُولَدْ" },
  { verseKey: "112:4", arabic: "وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ" },
];

const index = buildPassageIndex(verses);
const words = (text: string) => text.split(" ");

/** ASR words half a second apart, with an extra pause after each given index. */
const spoken = (texts: string[], pauseAfter: number[] = []) => {
  let at = 0;
  return texts.map((text, i) => {
    const startMs = at;
    at += pauseAfter.includes(i) ? 2500 : 500;
    return { text, startMs, endMs: startMs + 500 };
  });
};

const FATIHAH = "الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين اياك نعبد واياك نستعين اهدنا الصراط المستقيم";
const IKHLAS = "قل هو الله احد الله الصمد لم يلد ولم يولد ولم يكن له كفوا احد";

describe("findRecitedRuns", () => {
  it("finds the surah and ayah span of a single passage", () => {
    const runs = findRecitedRuns(spoken(words(FATIHAH)), index);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ surah: 1, fromAyah: 2, toAyah: 6, wordStart: 0 });
  });

  it("splits a recording that moves through several surahs, in order", () => {
    const asr = words(`${FATIHAH} امين الله اكبر ${IKHLAS} الله اكبر ${FATIHAH}`);
    const runs = findRecitedRuns(spoken(asr), index);
    expect(runs.map((r) => r.surah)).toEqual([1, 112, 1]);
    expect(runs[1]).toMatchObject({ fromAyah: 1, toAyah: 4 });
    for (let i = 1; i < runs.length; i++) {
      expect(runs[i].wordStart).toBeGreaterThan(runs[i - 1].wordEnd);
    }
  });

  it("parts neighbouring surahs at the pause between them", () => {
    const first = words(`${FATIHAH} كلمة كلمة كلمة كلمة`);
    const asr = spoken([...first, ...words(IKHLAS)], [first.length - 1]);
    const runs = findRecitedRuns(asr, index);
    expect(runs[0].wordEnd).toBe(first.length - 1);
    expect(runs[1].wordStart).toBe(first.length);
  });

  it("pulls a mistimed opening word up to the words that follow it", () => {
    const asr = [
      { text: "قل", startMs: 261_198, endMs: 264_198 },
      { text: "هو", startMs: 278_422, endMs: 278_762 },
    ];
    const [first] = rejoinOpenings(asr, [{ openingWord: 0 }]);
    expect(first).toMatchObject({ startMs: 278_022, endMs: 278_422 });
  });

  it("ignores a single stray phrase from another surah", () => {
    const asr = words(`${FATIHAH.split(" ").slice(0, 8).join(" ")} لم يلد ولم ${FATIHAH.split(" ").slice(8).join(" ")}`);
    expect(findRecitedRuns(spoken(asr), index).map((r) => r.surah)).toEqual([1]);
  });

  it("returns nothing when nothing matches", () => {
    expect(findRecitedRuns(spoken(words("hello world again and again")), index)).toEqual([]);
    expect(findRecitedRuns([], index)).toEqual([]);
  });
});

describe("chunkRun", () => {
  const wordsPerAyah = new Map([
    [2, 4],
    [3, 2],
    [4, 3],
    [5, 4],
    [6, 3],
  ]);

  it("keeps a short run whole", () => {
    const run = { fromAyah: 2, toAyah: 6, wordStart: 0, wordEnd: 15, anchors: [] };
    expect(chunkRun(run, wordsPerAyah, 100)).toEqual([{ fromAyah: 2, toAyah: 6, wordStart: 0, wordEnd: 15 }]);
  });

  it("cuts long runs at ayah ends, placing the cut between anchors", () => {
    const asr = words(FATIHAH);
    const anchors = anchorsIn(asr, verses.slice(1, 6));
    const run = { fromAyah: 2, toAyah: 6, wordStart: 0, wordEnd: asr.length - 1, anchors };
    const chunks = chunkRun(run, wordsPerAyah, 6);
    expect(chunks.map((c) => [c.fromAyah, c.toAyah])).toEqual([
      [2, 3],
      [4, 5],
      [6, 6],
    ]);
    // Ayah 4 begins at ASR word 6 ("مالك"); the cut must fall just before it.
    expect(chunks[1].wordStart).toBeGreaterThanOrEqual(4);
    expect(chunks[1].wordStart).toBeLessThanOrEqual(6);
    expect(chunks.at(-1)!.wordEnd).toBe(asr.length - 1);
    for (let i = 1; i < chunks.length; i++) expect(chunks[i].wordStart).toBe(chunks[i - 1].wordEnd + 1);
  });
});
