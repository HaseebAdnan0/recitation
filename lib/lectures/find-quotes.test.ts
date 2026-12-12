import { describe, expect, it } from "vitest";
import { buildPassageIndex, type VerseText } from "@/lib/align/detect-passage";
import { buildQuoteIndex, findQuotes } from "@/lib/lectures/find-quotes";

const verses: VerseText[] = [
  { verseKey: "2:21", arabic: "يَـٰٓأَيُّهَا ٱلنَّاسُ ٱعْبُدُوا۟ رَبَّكُمُ ٱلَّذِى خَلَقَكُمْ وَٱلَّذِينَ مِن قَبْلِكُمْ لَعَلَّكُمْ تَتَّقُونَ" },
  { verseKey: "3:8", arabic: "رَبَّنَا لَا تُزِغْ قُلُوبَنَا بَعْدَ إِذْ هَدَيْتَنَا وَهَبْ لَنَا مِن لَّدُنكَ رَحْمَةً ۚ إِنَّكَ أَنتَ ٱلْوَهَّابُ" },
  { verseKey: "16:90", arabic: "۞ إِنَّ ٱللَّهَ يَأْمُرُ بِٱلْعَدْلِ وَٱلْإِحْسَـٰنِ وَإِيتَآئِ ذِى ٱلْقُرْبَىٰ وَيَنْهَىٰ عَنِ ٱلْفَحْشَآءِ وَٱلْمُنكَرِ وَٱلْبَغْىِ ۚ يَعِظُكُمْ لَعَلَّكُمْ تَذَكَّرُونَ" },
  { verseKey: "26:8", arabic: "إِنَّ فِى ذَٰلِكَ لَـَٔايَةً ۖ وَمَا كَانَ أَكْثَرُهُم مُّؤْمِنِينَ" },
  { verseKey: "26:67", arabic: "إِنَّ فِى ذَٰلِكَ لَـَٔايَةً ۖ وَمَا كَانَ أَكْثَرُهُم مُّؤْمِنِينَ" },
  { verseKey: "64:1", arabic: "يُسَبِّحُ لِلَّهِ مَا فِى ٱلسَّمَـٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۖ لَهُ ٱلْمُلْكُ وَلَهُ ٱلْحَمْدُ ۖ وَهُوَ عَلَىٰ كُلِّ شَىْءٍ قَدِيرٌ" },
  { verseKey: "112:1", arabic: "قُلْ هُوَ ٱللَّهُ أَحَدٌ" },
  { verseKey: "112:2", arabic: "ٱللَّهُ ٱلصَّمَدُ" },
  { verseKey: "112:3", arabic: "لَمْ يَلِدْ وَلَمْ يُولَدْ" },
  { verseKey: "112:4", arabic: "وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ" },
];
const index = buildQuoteIndex(buildPassageIndex(verses), verses);

const heard = (text: string) =>
  text.split(" ").map((word, i) => ({ text: word, startMs: i * 500, endMs: i * 500 + 400 }));
const quotesIn = (text: string) => findQuotes(heard(text), index);

const JUSTICE = "إن الله يأمر بالعدل والإحسان وإيتاء ذي القربى وينهى عن الفحشاء والمنكر والبغي يعظكم لعلكم تذكرون";

describe("findQuotes", () => {
  it("finds a whole ayah inside ordinary speech", () => {
    const [quote, ...others] = quotesIn(`أيها الإخوة قال الله تعالى ${JUSTICE} فهذه الآية عظيمة`);
    expect(others).toEqual([]);
    expect(quote.isCertain).toBe(true);
    expect(quote.parts).toEqual([{ verseKey: "16:90", fromWord: 1, toWord: 16, wordStart: 5, wordEnd: 20 }]);
  });

  it("finds an ayah in an English talk", () => {
    const [quote] = quotesIn(`Allah says ${JUSTICE} which means justice`);
    expect(quote).toMatchObject({ isCertain: true, parts: [{ verseKey: "16:90", wordStart: 2 }] });
  });

  it("finds an ayah written with Urdu letters", () => {
    const [quote] = quotesIn(`اللہ نے فرمایا قل ھو اللہ احد اللہ الصمد لم یلد ولم یولد ولم یکن لہ کفوا احد`);
    expect(quote.isCertain).toBe(true);
    expect(quote.parts.map(({ verseKey }) => verseKey)).toEqual(["112:1", "112:2", "112:3", "112:4"]);
  });

  it("joins words the mushaf writes as one", () => {
    const [quote] = quotesIn("يا أيها الناس اعبدوا ربكم الذي خلقكم");
    expect(quote).toMatchObject({ isCertain: true, parts: [{ verseKey: "2:21", fromWord: 1, toWord: 6, wordStart: 0 }] });
  });

  it("forgives one misheard word deep inside a long quote", () => {
    const [quote] = quotesIn(JUSTICE.replace("القربى", "الكتاب"));
    expect(quote).toMatchObject({ isCertain: true, parts: [{ fromWord: 1, toWord: 16 }] });
  });

  it("only suggests an ayah when words are changed, added or left out", () => {
    const changed = JUSTICE.replace("بالعدل", "بالصدق");
    const added = JUSTICE.replace("ذي القربى", "ذي القربى والمساكين");
    const leftOut = JUSTICE.replace("ذي القربى ", "");
    for (const speech of [changed, added, leftOut]) {
      expect(quotesIn(speech).map(({ isCertain }) => isCertain)).toEqual([false]);
    }
  });

  it("does not take a paraphrase or a near miss for an ayah", () => {
    expect(quotesIn("قل هو الله واحد").some(({ isCertain }) => isCertain)).toBe(false);
    expect(quotesIn("إن الله يحب العدل والإحسان بين الناس ويكره الفحشاء والمنكر")).toEqual([]);
    expect(quotesIn("اعبدوا ربكم الذي خلقكم")).toEqual([]);
  });

  it("leaves adhkar that share an ayah's words as ordinary speech", () => {
    expect(quotesIn("لا إله إلا الله وحده لا شريك له له الملك وله الحمد وهو على كل شيء قدير")).toEqual([]);
  });

  it("never calls a dua an ayah by itself", () => {
    const dua = "ربنا لا تزغ قلوبنا بعد إذ هديتنا وهب لنا من لدنك رحمة إنك أنت الوهاب";
    expect(quotesIn(dua).map(({ isCertain }) => isCertain)).toEqual([false]);
  });

  it("asks when the same words are in two places", () => {
    expect(quotesIn("إن في ذلك لآية وما كان أكثرهم مؤمنين").map(({ isCertain }) => isCertain)).toEqual([false]);
  });

  it("does not join Arabic words parted by another language", () => {
    expect(quotesIn("قل هو means say he is الله أحد")).toEqual([]);
  });
});
