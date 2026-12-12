// Reads haramain.info posts. Everything is taken from what a post says; a field
// it does not state, or states two ways, is left out.

import type { Recording, RecordingKind, RecordingPrayer } from "../types.ts";
import { gregorianDay, hijriDate, type IsoDay } from "./dates.ts";
import { agreedImam, imamsNamed, type Mosque } from "./imams.ts";
import { readPassages, unbrokenVerses, type Passage } from "./passages.ts";

/** A post as Blogger's JSON feed returns it. */
export interface FeedPost {
  title: { $t: string };
  content?: { $t: string };
  category?: Array<{ term: string }>;
  link: Array<{ rel: string; href: string }>;
}

export interface HaramainRecording {
  recording: Recording;
  mosque: Mosque;
  /** The day in the Gregorian calendar. */
  date: IsoDay | null;
  passages: Passage[];
}

interface Service {
  name: string;
  kind: RecordingKind;
  prayer: RecordingPrayer | null;
  afterSunset?: boolean;
  pattern: RegExp;
}

const KHUTBAH = /khutba|khutub/i;
const SERVICES = {
  occasions: [
    { name: "Khatm dua", kind: "dua", prayer: null, afterSunset: true, pattern: /khata?m\b|khatm ?al|dua.{0,8}khat/i },
    { name: "Dua Qunoot", kind: "dua", prayer: null, afterSunset: true, pattern: /qun+[ou]+t|witr/i },
    { name: "Tahajjud", kind: "taraweeh", prayer: null, afterSunset: true, pattern: /tahaj+[ua]d/i },
    { name: "Taraweeh", kind: "taraweeh", prayer: null, afterSunset: true, pattern: /tara+w[ei]+h|trawe+h/i },
    { name: "Eid prayer", kind: "prayer", prayer: null, pattern: /\beid\b|eid ?(?:sala|khutba|ul|al)/i },
    { name: "Eclipse prayer", kind: "prayer", prayer: "eclipse", pattern: /eclipse|k[hu]*s[ou]+f/i },
    { name: "Prayer for rain", kind: "prayer", prayer: "rain", pattern: /istas?q|istis?q|\brain\b/i },
  ],
  daily: [
    { name: "Fajr", kind: "prayer", prayer: "fajr", pattern: /faja?r/i },
    { name: "Maghrib", kind: "prayer", prayer: "maghrib", afterSunset: true, pattern: /magh?rib/i },
    { name: "Isha", kind: "prayer", prayer: "isha", afterSunset: true, pattern: /ish?ha|isha/i },
    { name: "Jumuah", kind: "prayer", prayer: "jumuah", pattern: /jumu?'?a|friday/i },
  ],
} satisfies Record<string, Service[]>;

const MOSQUES: Array<[Mosque, RegExp]> = [
  ["makkah", /ma+k+[ae]+h|makakh|mecca/i],
  ["madinah", /mad[ei]+na/i],
];
const MOSQUE_NAMES: Record<Mosque, string> = { makkah: "Makkah", madinah: "Madinah" };

const NOT_RECITATION = /\ba(?:dh|z|th)a+n\b|\beid takb/i;
const RAMADAN = 9;
const LAST_NIGHT = 30;
const NEW_SECTION = /sura|sheikh|salaa?[ht]?\s*:|rak|khutba|led by/i;
const SURAH_LIST = /\bsura(?:h|t|s|hs)?\b/i;
const SURAH_LIST_END = /\(|\)|\bsheikh\b|\bled\b|\bby\b|\blisten\b|\bdownload\b|\baudio\b|\bvideo\b|\b(?:\d(?:st|nd|rd|th)|first|last|next|second|middle)\b|[-~_]{3,}/i;

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'" };

function plainText(html: string): string {
  return html
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (entity, name: string) => ENTITIES[name.toLowerCase()] ?? entity)
    .replace(/[‘’ʿʾ`´]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

const ARCHIVE_SERVER_FILE = /^https?:\/\/(?:ia\d+(?:\.us)?|www)\.archive\.org\/(?:\d+\/items|download)\//i;

/** One address for a file, whichever of archive.org's servers was linked. */
function permanentUrl(url: string): string {
  return url.replace(ARCHIVE_SERVER_FILE, "https://archive.org/download/").replace(/^http:/i, "https:");
}

const HOSTED_AUDIO = /https?:\/\/(?:[\w-]+\.)*(?:archive\.org\/(?:download|\d+\/items)|quranicaudio\.com)\/[^"'<>&]+?\.mp3/i;

interface Section {
  text: string;
  audio: string[];
}

/** A post is a description followed by its players and download links, sometimes several times over. */
function sectionsOf(html: string): Section[] {
  const sections: Section[] = [];
  let text = "";
  for (const token of html.split(/(<a\b[\s\S]*?<\/a>|<[^>]*>)/i)) {
    const url = token.startsWith("<") ? token.match(HOSTED_AUDIO)?.[0] : undefined;
    if (url) {
      const last = sections.at(-1);
      if (last && !NEW_SECTION.test(text)) last.audio.push(permanentUrl(url));
      else sections.push({ text: plainText(text), audio: [permanentUrl(url)] });
      text = "";
    } else if (!/^<a\b/i.test(token)) {
      text += token.startsWith("<") ? " " : token;
    }
  }
  return sections;
}

const fileName = (url: string) => {
  const name = url.slice(url.lastIndexOf("/") + 1).replace(/\.mp3$/i, "");
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

/** The same recitation is linked at two bit rates, and with or without takbeers and the adhan. */
function fileRank(url: string): number {
  const name = fileName(url);
  return (/(?:32|64)\s?k/i.test(name) ? 4 : 0) + (/ad?h?aan|adhan/i.test(name) ? 2 : 0) + (/no_?takbeer/i.test(name) ? 1 : 0);
}

const bestFile = (urls: string[]) => urls.reduce((best, url) => (fileRank(url) < fileRank(best) ? url : best));

/** Words of a name such as "7thJune10MakkahFajrsuratYusuf69-87SheikhGhamdi". */
function fileWords(url: string): string {
  return plainText(
    fileName(url)
      .replace(/([a-z])(sura[ht])/g, "$1 $2")
      .replace(/(sura(?:h|t|s|hs)?)(?=[A-Z])/gi, "$1 ")
      .replace(/([a-z])(?=[A-Z\d])/g, "$1 ")
      .replace(/(\d)(?=[A-Z])/g, "$1 ")
      .replace(/_/g, " "),
  );
}

interface Description {
  /** The text with the surahs taken out, since "Fajr" and "Jumuah" are surahs too. */
  rest: string;
  surahs: string;
  surahsFirst: boolean;
}

function describe(text: string): Description {
  const start = text.match(SURAH_LIST) ?? text.match(/(?<=\bsala+[ht]?\s*:\s*)\S/i);
  if (start?.index === undefined) return { rest: text, surahs: "", surahsFirst: false };
  const list = text.slice(start.index);
  const length = list.match(SURAH_LIST_END)?.index ?? list.length;
  const before = text.slice(0, start.index);
  return {
    rest: `${before} ${list.slice(length)}`,
    surahs: list.slice(0, length),
    surahsFirst: !/sheikh|led by/i.test(before) && /sheikh|led by/i.test(list.slice(length)),
  };
}

function earliest(services: Service[], text: string): Service | null {
  const found = services
    .map((service) => ({ service, index: text.search(service.pattern) }))
    .filter(({ index }) => index >= 0)
    .sort((a, b) => a.index - b.index);
  return found[0]?.service ?? null;
}

function serviceIn(texts: string[]): Service | null {
  for (const text of texts) {
    const service = earliest(SERVICES.occasions, text) ?? earliest(SERVICES.daily, text);
    if (service) return service;
  }
  return null;
}

function mosqueIn(texts: string[]): Mosque | null {
  for (const text of texts) {
    const named = MOSQUES.filter(([, pattern]) => pattern.test(text));
    if (named.length === 1) return named[0][0];
  }
  return null;
}

/** Some posts link the file of a different prayer by mistake. */
function linksAnotherPrayer(file: string, mosque: Mosque, service: Service): boolean {
  const linkedMosque = mosqueIn([file]);
  const linkedPrayer = earliest(SERVICES.daily, file);
  const isDaily = SERVICES.daily.some(({ name }) => name === service.name);
  return (linkedMosque !== null && linkedMosque !== mosque) || (isDaily && linkedPrayer !== null && linkedPrayer.name !== service.name);
}

/** The night of Ramadan, from "Night 27" or a file called "27thNight". */
function nightIn(texts: string[]): number | null {
  for (const text of texts) {
    const match = text.match(/night\s*(\d{1,2})(?!\d)/i) ?? text.match(/\b(\d{1,2})\s*(?:st|nd|rd|th)\s*night/i);
    const night = Number(match?.[1]);
    if (night >= 1 && night <= LAST_NIGHT) return night;
  }
  return null;
}

function hijriYearIn(texts: string[]): number | null {
  const years = new Set(texts.flatMap((text) => text.match(/(?<!\d)14[0-4]\d(?!\d)/g) ?? []));
  return years.size === 1 ? Number([...years][0]) : null;
}

type When = Pick<Recording, "year" | "month" | "day" | "night">;

function whenRecited(service: Service, title: string, date: IsoDay | null, texts: string[]): When {
  const night = service.kind === "taraweeh" || service.kind === "dua" ? nightIn(texts) : null;
  const hijri = hijriDate(title, date, service.afterSunset ?? false);
  if (!night) return { year: hijri?.year ?? null, month: hijri?.month ?? null, day: hijri?.day ?? null, night: null };
  return { year: hijriYearIn(texts) ?? hijri?.year ?? null, month: RAMADAN, day: null, night };
}

const HARAMAIN_URL = "https://www.haramain.info/";

/** The post's address without the site and extension, e.g. "2026/12/makkah-fajr-10th-december-2026". */
function postPath(post: FeedPost): string | null {
  const url = post.link.find(({ rel }) => rel === "alternate")?.href;
  return url?.match(/haramain\.info\/(.+)\.html$/i)?.[1] ?? null;
}

function recordingId(path: string, index: number): string {
  return `haramain/${path}${index > 0 ? `/${index + 1}` : ""}`;
}

/** The recitations in a post, or none if it has no audio or does not say what it is. */
export function parsePost(post: FeedPost): HaramainRecording[] {
  const path = postPath(post);
  const sections = sectionsOf(post.content?.$t ?? "");
  if (!path || sections.length === 0) return [];

  const title = plainText(post.title.$t);
  const labels = (post.category ?? []).map(({ term }) => plainText(term));
  const opening = describe(sections[0].text);
  const date = gregorianDay(title);

  return sections.flatMap((section, index) => {
    const audioUrl = bestFile(section.audio);
    const file = describe(fileWords(audioUrl));
    const own = describe(section.text);
    const texts = [own.rest, title, opening.rest, file.rest, ...labels];
    const mosque = mosqueIn(texts);
    const service = serviceIn(texts);
    if (!mosque || !service || NOT_RECITATION.test(`${title} ${own.rest}`)) return [];
    if (linksAnotherPrayer(file.rest, mosque, service)) return [];

    const isSermon = KHUTBAH.test(file.rest) || (KHUTBAH.test(own.rest) && !/sala+[ht]/i.test(file.rest));
    const coversWholeNight = service.kind === "taraweeh" && own.surahsFirst && sections.length > 1;
    const passages = isSermon || coversWholeNight ? null : (readPassages(own.surahs) ?? readPassages(file.surahs));

    const sameImamThroughout = service.kind === "prayer";
    const credit = imamsNamed(own.rest, mosque);
    const imam = agreedImam([
      credit.length > 0 || !sameImamThroughout ? credit : imamsNamed(opening.rest, mosque),
      imamsNamed(file.rest, mosque),
      sameImamThroughout ? labels.flatMap((label) => imamsNamed(label, mosque)) : [],
    ]);

    const recording: Recording = {
      id: recordingId(path, index),
      reciter: imam ?? `${mosque}-imams`,
      kind: isSermon ? "sermon" : service.kind,
      title: `${MOSQUE_NAMES[mosque]} ${service.name}${isSermon ? " khutbah" : ""}`,
      surahs: [...new Set(passages?.map(({ surah }) => surah))],
      verses: passages && unbrokenVerses(passages),
      ...whenRecited(service, title, date, texts),
      prayer: service.prayer,
      set: null,
      audioUrl,
      bytes: null,
      pageUrl: `${HARAMAIN_URL}${path}.html`,
    };
    return [{ recording, mosque, date, passages: passages ?? [] }];
  });
}
