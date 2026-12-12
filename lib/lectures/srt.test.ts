import { describe, expect, it } from "vitest";
import type { LectureCaption } from "@/lib/lectures/captions";
import { captionsToSrt, toSrt } from "@/lib/lectures/srt";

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
  translations: new Map([[112, new Map([[1, "کہو کہ وہ (ذات پاک جس کا نام) الله (ہے) ایک ہے"]])]]),
};

const captions: LectureCaption[] = [
  { id: "1", startMs: 0, endMs: 1500, text: "قال الله", translation: "اللہ نے فرمایا" },
  {
    id: "2",
    startMs: 1500,
    endMs: 4000,
    text: "كل هو الله احد",
    translation: "ہر کوئی ایک ہے",
    quote: { verseKey: "112:1", fromWord: 1, toWord: 4 },
  },
];

const AYAH = "قُلْ هُوَ ٱللَّهُ أَحَدٌ";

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
  it("shows the verified ayah and its published translation in place of the transcript", () => {
    const srt = captionsToSrt(captions, "translated", library);
    expect(srt).toContain(`${AYAH}\nکہو کہ وہ (ذات پاک جس کا نام) الله (ہے) ایک ہے\n(Al-Ikhlas 112:1)`);
    expect(srt).not.toContain("كل هو");
    expect(srt).not.toContain("ہر کوئی");
  });

  it("labels the machine translation of ordinary speech", () => {
    expect(captionsToSrt(captions, "translated", library)).toContain("[Machine translation]\nقال الله\nاللہ نے فرمایا");
  });

  it("keeps the Arabic track to Arabic and the reference", () => {
    const srt = captionsToSrt(captions, "arabic", library);
    expect(srt).toContain(`${AYAH}\n(Al-Ikhlas 112:1)`);
    expect(srt).not.toMatch(/Machine translation|اللہ نے|کہو/);
  });

  it("refuses to write the transcript when an ayah has not loaded", () => {
    expect(() => captionsToSrt(captions, "arabic", { ayahs: new Map(), translations: new Map() })).toThrow();
  });
});
