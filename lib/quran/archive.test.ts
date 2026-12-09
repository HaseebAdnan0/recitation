import { describe, it, expect } from "vitest";
import {
  archiveDetailsUrl,
  archiveDownloadUrl,
  archiveLabel,
  getArchiveCollection,
  matchSurahAudioFile,
} from "./archive";

describe("archive recitations catalog", () => {
  it("resolves standard and odd-named Makkah and Madinah items", () => {
    expect(getArchiveCollection({ mosque: "makkah", year: 1447 })?.itemId).toBe("MakkahTaraweeh1447");
    expect(getArchiveCollection({ mosque: "makkah", year: 1446 })).toMatchObject({
      itemId: "MakkahTaraweeh1446fixed",
      fallbackItemId: "MakkahTaraweeh1446",
    });
    expect(getArchiveCollection({ mosque: "makkah", year: 1441 })?.itemId).toBe(
      "MakkahTaraweehTahajjud1441",
    );
    expect(getArchiveCollection({ mosque: "madinah", year: 1441 })?.itemId).toBe(
      "MadeenahTaraweehTahajjud1441",
    );
    expect(getArchiveCollection({ mosque: "madinah", year: 1445 })?.itemId).toBe(
      "MadeenahTaraweeh1445",
    );
  });

  it("matches exact and prefixed 3-digit surah MP3 filenames", () => {
    const files = [
      "MakkahTaraweeh1446_meta.xml",
      "001.mp3",
      "002 - Al-Baqarah.mp3",
      "audio/067.mp3",
      "114_An-Nas.mp3",
    ];
    expect(matchSurahAudioFile(files, 1)).toBe("001.mp3");
    expect(matchSurahAudioFile(files, 2)).toBe("002 - Al-Baqarah.mp3");
    expect(matchSurahAudioFile(files, 67)).toBe("audio/067.mp3");
    expect(matchSurahAudioFile(files, 114)).toBe("114_An-Nas.mp3");
    expect(matchSurahAudioFile(files, 55)).toBeNull();
  });

  it("formats labels and archive.org URLs with proper encoding", () => {
    expect(archiveLabel({ mosque: "makkah", year: 1446 })).toBe("Makkah Taraweeh 1446");
    expect(archiveDetailsUrl("MakkahTaraweeh1446fixed")).toBe(
      "https://archive.org/details/MakkahTaraweeh1446fixed",
    );
    expect(archiveDownloadUrl("MakkahTaraweeh1446fixed", "067 - Al-Mulk.mp3")).toBe(
      "https://archive.org/download/MakkahTaraweeh1446fixed/067%20-%20Al-Mulk.mp3",
    );
  });
});
