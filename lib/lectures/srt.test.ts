import { describe, expect, it } from "vitest";
import type { LectureCaption } from "@/lib/lectures/captions";
import { captionsToSrt, mainLanguage, toSrt } from "@/lib/lectures/srt";

const arabicWords = ["قُلْ", "هُوَ", "ٱللَّهُ", "أَحَدٌ"];
const library = {
  ayahs: new Map([
    [
      112,
      [
        {
          number: 1,
          verseKey: "112:1",
          arabic: arabicWords.join(" "),
          words: arabicWords.map((textUthmani, i) => ({ position: i + 1, textUthmani })),
        },
      ],
    ],
  ]),
  translations: new Map([[112, new Map([[1, "Say, “He is Allah, [who is] One,"]])]]),
};

const captions: LectureCaption[] = [
  { id: "1", startMs: 0, endMs: 1500, text: "قال الله", english: "Allah said" },
  {
    id: "2",
    startMs: 1500,
    endMs: 4000,
    text: "كل هو الله احد",
    english: "Everyone is one",
    quote: { verseKey: "112:1", fromWord: 1, toWord: 4 },
  },
  { id: "3", startMs: 4000, endMs: 5000, text: "Thank you" },
];

const AYAH = "قُلْ هُوَ ٱللَّهُ أَحَدٌ\nSay, “He is Allah, [who is] One,\n(Al-Ikhlas 112:1)";

describe("toSrt", () => {
  it("numbers captions and writes times to the millisecond", () => {
    expect(toSrt([{ startMs: 3_723_004, endMs: 3_725_000, text: "Hello" }])).toBe(
      "1\n01:02:03,004 --> 01:02:05,000\nHello\n",
    );
  });

  it("skips empty captions and keeps blank lines and arrows out of the rest", () => {
    const srt = toSrt([
      { startMs: 0, endMs: 1000, text: "  " },
      { startMs: 1000, endMs: 2000, text: "a\n\nb --> c" },
    ]);
    expect(srt).toBe("1\n00:00:01,000 --> 00:00:02,000\na\nb → c\n");
  });
});

describe("captionsToSrt", () => {
  it("shows the verified ayah in place of the transcript, on both tracks", () => {
    for (const track of ["spoken", "english"] as const) {
      const srt = captionsToSrt(captions, track, library);
      expect(srt).toContain(AYAH);
      expect(srt).not.toContain("كل هو");
      expect(srt).not.toContain("Everyone is one");
    }
  });

  it("labels the machine translation and leaves spoken English alone", () => {
    const srt = captionsToSrt(captions, "english", library);
    expect(srt).toContain("[Machine translation]\nAllah said");
    expect(srt).toContain("\nThank you\n");
    expect(captionsToSrt(captions, "spoken", library)).not.toContain("Machine translation");
  });

  it("refuses to write the transcript when an ayah has not loaded", () => {
    expect(() => captionsToSrt(captions, "spoken", { ayahs: new Map(), translations: new Map() })).toThrow();
  });
});

describe("mainLanguage", () => {
  const say = (text: string) => [{ id: "1", startMs: 0, endMs: 1, text }];
  it("tells Arabic, Urdu and English apart", () => {
    expect(mainLanguage(say("الحمد لله نحمده ونستعينه"))).toBe("ar");
    expect(mainLanguage(say("آج ہم نماز کے بارے میں بات کریں گے"))).toBe("ur");
    expect(mainLanguage(say("Today we talk about salah"))).toBe("en");
  });
});
