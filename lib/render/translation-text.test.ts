import { describe, expect, it } from "vitest";
import { scriptFamilies, textDirection, textPieces, translationFamily, wrapText } from "@/lib/render/translation-text";

const URDU = "سب تعریف اللہ تعالیٰ کے لئے ہے، جو تمام جہانوں کا پالنے والا ہے۔";
const CHINESE = "一切赞颂，全归真主，众世界的主。";
const lengthOf = (line: string) => line.length;

describe("textDirection", () => {
  it.each([
    ["Urdu", URDU],
    ["Persian", "ستایش مخصوص الله است که پروردگار جهانیان است."],
    ["Pashto", "ټول صفتونه خاص د الله لپاره دي"],
    ["Uyghur", "جىمى ھەمدۇ سانا ئاللاھقا خاستۇر."],
    ["Hebrew", "השבח לאללה, ריבון העולמים,"],
    ["Divehi", "އެންމެހައި تَعْرِيف އާއި"],
    ["N'Ko", "ߕߊ߲߬ߘߏ ߊߟߊ߫ ߦߋ߫"],
  ])("writes %s right to left", (_, text) => {
    expect(textDirection(text)).toBe("rtl");
  });

  it.each([
    ["English", "Praise be to Allah"],
    ["Roman Urdu", "Tareef Allah hi ke liye hai"],
    ["Bengali", "সমস্ত প্রশংসা আল্লাহর জন্য"],
    ["nothing", ""],
  ])("writes %s left to right", (_, text) => {
    expect(textDirection(text)).toBe("ltr");
  });

  it("goes by most of the letters, not the first", () => {
    expect(textDirection("الله is the Lord of the worlds")).toBe("ltr");
    expect(textDirection("(Quran) سب تعریف اللہ کے لئے ہے")).toBe("rtl");
  });
});

describe("translationFamily", () => {
  it("keeps the chosen font for Latin letters", () => {
    expect(translationFamily("Hamd, âlemlerin Rabbi içindir", "Arial")).toBe("Arial");
  });

  it("puts the script's own font first", () => {
    expect(translationFamily(URDU, "Arial")).toBe('"Noto Naskh Arabic", Arial');
    expect(translationFamily("हर प्रकार की प्रशंसा", "Arial")).toBe('"Noto Sans Devanagari", Arial');
  });

  it("keeps the chosen font first around a borrowed sign", () => {
    expect(translationFamily("the Prophet ﷺ said", "Arial")).toBe('Arial, "Noto Naskh Arabic"');
  });

  it("uses Japanese forms for Japanese", () => {
    expect(scriptFamilies("万有の主")[0]).toBe("Noto Sans JP");
    expect(scriptFamilies(CHINESE)).toEqual(["Noto Sans SC"]);
  });
});

describe("wrapText", () => {
  it("breaks at spaces", () => {
    expect(wrapText("one two three four", 9, lengthOf)).toEqual(["one two", "three", "four"]);
  });

  it("keeps right-to-left words in reading order with their punctuation", () => {
    const lines = wrapText(URDU, 20, lengthOf);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe(URDU);
    expect(lines.at(-1)).toMatch(/۔$/);
  });

  it.each([
    ["Chinese", CHINESE],
    ["Thai", "การสรรเสริญทั้งหลายนั้นเป็นสิทธิของอัลลอฮฺ"],
    ["Khmer", "រាល់ការសរសើរគឺចំពោះអល់ឡោះ"],
  ])("breaks %s, which has no spaces", (_, text) => {
    const lines = wrapText(text, 12, lengthOf);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join("")).toBe(text);
  });

  it("never starts a line with closing punctuation or ends one with an opening bracket", () => {
    const text = "万有の主，（アッラー）にこそ。";
    const pieces = textPieces(text).map(({ start, end }) => text.slice(start, end));
    expect(pieces.join("")).toBe(text);
    for (const piece of pieces) {
      expect(piece).not.toMatch(/^[，）。]/);
      expect(piece).not.toMatch(/（$/);
    }
  });

  it("has no lines without text", () => {
    expect(wrapText("", 10, lengthOf)).toEqual([]);
  });
});
