import { describe, expect, it } from "vitest";
import { compact, expand } from "@/lib/recordings/haramain/compact";
import { hijriDate } from "@/lib/recordings/haramain/dates";
import { parsePost, type FeedPost } from "@/lib/recordings/haramain/parse";
import { readPassages, unbrokenVerses } from "@/lib/recordings/haramain/passages";

function post(title: string, path: string, html: string, labels: string[] = []): FeedPost {
  return {
    title: { $t: title },
    content: { $t: html },
    category: labels.map((term) => ({ term })),
    link: [{ rel: "alternate", href: `http://www.haramain.info/${path}.html` }],
  };
}

const MIRROR = "https://mirrors.quranicaudio.com/haramain/2026/12";
const ARCHIVE = "http://archive.org/download";

const DOSARY_FAJR = post(
  "Makkah Fajr - 10th December 2026",
  "2026/12/makkah-fajr-10th-december-2026",
  `<b><span>Makkah Fajr</span> </b><br /> <span>(Surah Yasin 1-19 &amp; 20-35)</span> <b>Sheikh Dosary</b><br />
   <audio controls="controls"><source src="${MIRROR}/makkah/SheikhDosary_Fajr-2026-12-10.mp3" type="audio/mpeg"></source></audio>
   <a href="${MIRROR}/makkah/SheikhDosary_Fajr-2026-12-10.mp3">Download 128kbps Audio</a>`,
  ["1) Makkah Fajr - فجر في مكة", "شيخ  الدوسري - Sheikh Dosary"],
);

const only = (feedPost: FeedPost) => {
  const parsed = parsePost(feedPost);
  expect(parsed).toHaveLength(1);
  return parsed[0];
};

describe("parsePost", () => {
  it("reads a recent prayer, joining two rakahs of one passage", () => {
    expect(only(DOSARY_FAJR)).toEqual({
      mosque: "makkah",
      date: "2026-12-10",
      passages: [
        { surah: 36, ayahs: [1, 19] },
        { surah: 36, ayahs: [20, 35] },
      ],
      recording: {
        id: "haramain/2026/12/makkah-fajr-10th-december-2026",
        reciter: "yasser-al-dosari",
        kind: "prayer",
        title: "Makkah Fajr",
        surahs: [36],
        verses: [36, 1, 35],
        year: 1448,
        month: 7,
        day: 1,
        night: null,
        prayer: "fajr",
        set: null,
        audioUrl: `${MIRROR}/makkah/SheikhDosary_Fajr-2026-12-10.mp3`,
        bytes: null,
        pageUrl: "https://www.haramain.info/2026/12/makkah-fajr-10th-december-2026.html",
      },
    });
  });

  it("reads an old post whose title is only dates, from any archive.org server", () => {
    const { recording } = only(
      post(
        "7th June 2010 - 24th Jumada Ath-Thaani 1431",
        "2010/06/7th-june-2010-24th-jumada-ath-thaani_07",
        `<strong>Makkah Fajr</strong><br />(Surat Yusuf 69-87) <strong>Sheikh Ghamdi</strong>
         <a href="http://www.archive.org/download/x/7thJune10MakkahFajrsuratYusuf69-87SheikhGhamdi.mp3">Download</a>`,
      ),
    );
    expect(recording).toMatchObject({ reciter: "khalid-al-ghamdi", verses: [12, 69, 87], year: 1431, month: 6, day: 24 });
    expect(recording.audioUrl).toMatch(/^https:\/\/archive\.org\/download\/x\//);
  });

  it("takes the surah from the file name when the post leaves it blank", () => {
    const { recording } = only(
      post(
        "6th June 2010",
        "2010/06/x",
        `Makkah Fajr (Surah ) Sheikh Ghamdi <a href="${ARCHIVE}/x/7thJune10MakkahFajrsuratYusuf69-87SheikhGhamdi.mp3">Download</a>`,
      ),
    );
    expect(recording.verses).toEqual([12, 69, 87]);
  });

  it("leaves the surah out when nothing names it", () => {
    const { recording } = only(
      post(
        "14th Jumada al Akhir 1437 ~ 22nd March 2016",
        "2016/03/x",
        `Madeenah 'Isha ( Surah ) Sheikh Qaasim <a href="${ARCHIVE}/x/SheikhQaasim_Isha_3-22-16.mp3">Download</a>`,
      ),
    );
    expect(recording).toMatchObject({ reciter: "abdulmohsin-al-qasim", prayer: "isha", surahs: [], verses: null });
  });

  it("credits the mosque when the imams named contradict each other", () => {
    const { recording } = only(
      post(
        "8th Rabee ath Thani 1443 ~ 13th November 2021",
        "2021/11/x",
        `Madeenah Fajr (Surah Hajj: Ayaah 1-14) Sheikh Bu'ayjaan <a href="${ARCHIVE}/x/SheikhMuhanna_Fajr_11-13-21.mp3">Download</a>`,
      ),
    );
    expect(recording.reciter).toBe("madinah-imams");
  });

  it("skips a post that links another prayer's file", () => {
    const html = `Madeenah 'Isha ( Surah Yunus: Ayaah 19-27 ) Sheikh Thubayty
      <a href="${ARCHIVE}/x/29thNov2021MakkahIshaSheikhBaleelah.mp3">Download</a>`;
    expect(parsePost(post("29th November 2021", "2021/11/x", html))).toEqual([]);
  });

  it("does not take Surah Fajr for the Fajr prayer", () => {
    const { recording } = only(
      post(
        "18th Shabaan 1433 ~ 7th July 2012",
        "2012/07/x",
        `Makkah 'Isha ( Surah Fajr ) Sheikh Sudais <a href="${ARCHIVE}/x/SheikhSudais_Isha_7-7-12_32kbps.mp3">Download</a>`,
      ),
    );
    expect(recording).toMatchObject({ prayer: "isha", surahs: [89] });
  });

  it("separates the Friday khutbah from the prayer", () => {
    const parsed = parsePost(
      post(
        "Makkah Jumuah - 04th December 2026",
        "2026/12/makkah-jumuah",
        `Makkah Jumu&#39;ah Khutbah Sheikh Sudais <a href="${MIRROR}/makkah/SheikhSudais_JumuaKhutbah-2026-12-04.mp3">Download</a>
         -------- Salaah: Surah Al-A'la &amp; Surah Al-Ghashiyah 1-7 &amp; Surah Al-Ghashiyah 17-26
         <a href="${MIRROR}/makkah/SheikhSudais_JumuaSalah-2026-12-04.mp3">Download</a>`,
      ),
    );
    expect(parsed.map(({ recording: { id, kind, reciter, surahs } }) => ({ id, kind, reciter, surahs }))).toEqual([
      { id: "haramain/2026/12/makkah-jumuah", kind: "sermon", reciter: "abdulrahman-al-sudais", surahs: [] },
      { id: "haramain/2026/12/makkah-jumuah/2", kind: "prayer", reciter: "abdulrahman-al-sudais", surahs: [87, 88] },
    ]);
  });

  it("reads each imam's part of a Taraweeh night, in the version with takbeers", () => {
    const folder = `${ARCHIVE}/ramadan1446makkahtaraweeh`;
    const parsed = parsePost(
      post(
        "Makkah Taraweeh 1446 - Night 20",
        "2025/03/makkah-taraweeh-1446-night-20",
        `1st 6 Rakah led by Sheikh Dosary Surahs Isra: Ayaah 53-111 &amp; Kahf: 1-26
         <a href="${folder}/20ramadan1446first6_notakbeer.mp3">x</a> Download Audio: <a href="${folder}/20ramadan1446first6.mp3">128kbps</a> w/ Takbeer ~~~~~~~~
         Last 4 Rakah led by Sheikh Mu'ayqali Surah Kahf: Ayaah 27-82 <a href="${folder}/20ramadan1446last4.mp3">x</a>`,
        ["شيخ  الدوسري - Sheikh Dosary"],
      ),
    ).map(({ recording }) => recording);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ reciter: "yasser-al-dosari", surahs: [17, 18], year: 1446, month: 9, night: 20 });
    expect(parsed[0].audioUrl).toMatch(/first6\.mp3$/);
    expect(parsed[1]).toMatchObject({ reciter: "maher-al-muaiqly", verses: [18, 27, 82], kind: "taraweeh" });
  });

  it("skips the adhan, videos and notices", () => {
    expect(parsePost(post("Madeenah Fajr Adhaan", "2012/02/x", `<a href="${ARCHIVE}/x/adhan.mp3">Download</a>`))).toEqual([]);
    expect(parsePost(post("6th June 2010", "2010/06/x", `Makkah Isha <a href="${ARCHIVE}/x/isha.wmv">Video</a>`))).toEqual([]);
    expect(parsePost(post("Help Requested", "2012/07/x", "Assalaamu alaikum"))).toEqual([]);
  });
});

describe("readPassages", () => {
  it.each([
    ["Surahs Naba: Ayaah 17-40 & 'Abasa: 33-42", [[78, [17, 40]], [80, [33, 42]]]],
    ["Surat Al-Inshirah wa Al-Feel", [[94, null], [105, null]]],
    ["Surah Ibrahim 14:1-12", [[14, [1, 12]]]],
    ["Surat Al-Baqara 284-End", [[2, [284, 286]]]],
    ["Surah Al-Baqarah 286", [[2, [286, 286]]]],
    ["Surah Al-Fath 20-400", [[48, null]]],
    ["Surat Al-Mujadilah - Surat As-Saff", [[58, null], [59, null], [60, null], [61, null]]],
  ])("reads %s", (text, expected) => {
    expect(readPassages(text)?.map(({ surah, ayahs }) => [surah, ayahs])).toEqual(expected);
  });

  it("gives up on a list it only partly understands", () => {
    expect(readPassages("Surahs Duha & Xyzzy")).toBeNull();
    expect(readPassages("Surah Yusuf 14:1-12")).toBeNull();
  });

  it("does not claim the ayahs between two separate passages", () => {
    expect(unbrokenVerses(readPassages("Surah Al-Ghashiyah 1-7 & 17-26") ?? [])).toBeNull();
  });
});

describe("hijriDate", () => {
  it("starts the day at sunset", () => {
    expect(hijriDate("Makkah Fajr - 10th December 2026", "2026-12-10", false)).toEqual({ year: 1448, month: 7, day: 1 });
    expect(hijriDate("Makkah Isha - 10th December 2026", "2026-12-10", true)).toEqual({ year: 1448, month: 7, day: 2 });
  });

  it("keeps the date the title states, unless it is a typo", () => {
    expect(hijriDate("22nd Shawwal 1439 ~ 5th July 2018", "2018-07-05", true)).toEqual({ year: 1439, month: 10, day: 22 });
    expect(hijriDate("22nd Shawwal 1429 ~ 5th July 2018", "2018-07-05", true)?.year).toBe(1439);
  });
});

describe("compact", () => {
  it("stores recordings without losing anything", () => {
    const recordings = parsePost(DOSARY_FAJR).map(({ recording }) => recording);
    expect(expand(JSON.parse(JSON.stringify(compact(recordings))))).toEqual(recordings);
  });
});
