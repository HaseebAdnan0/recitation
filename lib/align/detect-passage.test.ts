import { describe, it, expect } from "vitest";
import { buildPassageIndex, detectPassage, type VerseText } from "./detect-passage";

// Al-Fatihah plus the opening of Al-Ikhlas: the Bismillah and "الرحمن الرحيم"
// repeat, so detection has to lean on the phrases unique to each surah.
const verses: VerseText[] = [
  { verseKey: "1:1", arabic: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
  { verseKey: "1:2", arabic: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ" },
  { verseKey: "1:3", arabic: "ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
  { verseKey: "1:4", arabic: "مَٰلِكِ يَوْمِ ٱلدِّينِ" },
  { verseKey: "1:5", arabic: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ" },
  { verseKey: "112:1", arabic: "قُلْ هُوَ ٱللَّهُ أَحَدٌ" },
  { verseKey: "112:2", arabic: "ٱللَّهُ ٱلصَّمَدُ" },
  { verseKey: "112:3", arabic: "لَمْ يَلِدْ وَلَمْ يُولَدْ" },
  { verseKey: "112:4", arabic: "وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ" },
];

const index = buildPassageIndex(verses);

describe("detectPassage", () => {
  it("finds the surah and ayah span from plain ASR words", () => {
    const asr = "الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين".split(" ");
    expect(detectPassage(asr, index)).toMatchObject({ surah: 1, fromAyah: 2, toAyah: 4 });
  });

  it("ignores ASR noise between recognised phrases", () => {
    const asr = "قل هو الله احد اممم الله الصمد لم يلد ولم يولد".split(" ");
    expect(detectPassage(asr, index)).toMatchObject({ surah: 112, fromAyah: 1, toAyah: 3 });
  });

  it("ignores a stray hit far from the recited run", () => {
    const far: VerseText[] = [
      ...verses.slice(0, 5),
      ...Array.from({ length: 10 }, (_, i) => ({ verseKey: `1:${i + 6}`, arabic: `كلمة${i} اخرى${i} هنا${i}` })),
      { verseKey: "1:16", arabic: "مَٰلِكِ يَوْمِ ٱلدِّينِ" },
    ];
    // "مالك يوم الدين" also hits the far-off copy in 1:16.
    const asr = "الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين".split(" ");
    expect(detectPassage(asr, buildPassageIndex(far))).toMatchObject({ surah: 1, fromAyah: 2, toAyah: 4 });
  });

  it("returns null when nothing matches", () => {
    expect(detectPassage(["hello", "world", "again"], index)).toBeNull();
    expect(detectPassage([], index)).toBeNull();
  });
});
