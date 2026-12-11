// Derive our own browsing structure from the yaldosry.com mirror.
//
//   node scripts/organize-yaldosry.mjs <mirrorDir>
//
// Reads catalog.json (the source's structure, never modified) and writes
// library.json: one entry per recording with surah, verse, Hijri date, prayer
// and style read from its title. Every entry keeps its original path and title.
// Also writes data/recordings/yasser-al-dosari.json, the trimmed copy the site
// serves, without the recordings whose audio could not be reached.

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RECITER = "yasser-al-dosari";
const VERSES_URL = "https://api.quran.com/api/v4/quran/verses/imlaei";
const CHAPTERS_URL = "https://api.quran.com/api/v4/chapters?language=ar";
/** Shorter matches turn up by chance in ordinary Arabic titles. */
const MIN_MATCH_WORDS = 3;
const MIN_MATCH_LETTERS = 8;

const mirrorDir = process.argv[2];
if (!mirrorDir) {
  console.error("Usage: node scripts/organize-yaldosry.mjs <mirrorDir>");
  process.exit(1);
}

async function cachedJson(name, url) {
  const file = path.join(mirrorDir, name);
  if (existsSync(file)) return JSON.parse(await readFile(file, "utf8"));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const data = await res.json();
  await writeFile(file, JSON.stringify(data));
  return data;
}

function westernDigits(text) {
  return text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** Plain letters only, so spelling variants of one name compare equal. */
function plain(text) {
  return westernDigits(text)
    .normalize("NFKC")
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[ىئ]/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ء/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Letters without alef: Uthmani and everyday spelling differ mostly there. */
const skeleton = (word) => word.replace(/ا/g, "") || word;
const skeletonWords = (text) => plain(text).split(" ").filter(Boolean).map(skeleton);

function buildVerseIndex(verses) {
  const words = [];
  for (const { verse_key: key, text_imlaei: text } of verses) {
    const [surah, ayah] = key.split(":").map(Number);
    for (const word of skeletonWords(text)) words.push({ word, surah, ayah });
  }
  const starts = new Map();
  for (let i = 0; i + MIN_MATCH_WORDS <= words.length; i++) {
    const gram = words.slice(i, i + MIN_MATCH_WORDS).map((w) => w.word).join(" ");
    if (!starts.has(gram)) starts.set(gram, []);
    starts.get(gram).push(i);
  }
  return { words, starts };
}

/** Longest run of title words found in the Quran, with every place it occurs. */
function findQuotedVerse(title, { words, starts }, namedSurahs) {
  const titleWords = skeletonWords(title);
  let best = { length: 0, places: [] };
  for (let t = 0; t + MIN_MATCH_WORDS <= titleWords.length; t++) {
    const gram = titleWords.slice(t, t + MIN_MATCH_WORDS);
    if (gram.join("").length < MIN_MATCH_LETTERS) continue;
    for (const start of starts.get(gram.join(" ")) ?? []) {
      let length = MIN_MATCH_WORDS;
      while (
        t + length < titleWords.length &&
        words[start + length]?.word === titleWords[t + length] &&
        words[start + length].surah === words[start].surah
      ) {
        length++;
      }
      if (length > best.length) best = { length, places: [start] };
      else if (length === best.length) best.places.push(start);
    }
  }
  if (best.length === 0) return null;
  const inNamed = best.places.filter((p) => namedSurahs.includes(words[p].surah));
  const places = inNamed.length > 0 ? inNamed : best.places;
  const { surah, ayah } = words[places[0]];
  const keys = new Set(places.map((p) => `${words[p].surah}:${words[p].ayah}`));
  return {
    surah,
    fromAyah: ayah,
    toAyah: words[places[0] + best.length - 1].ayah,
    certain: keys.size === 1,
    ...(keys.size > 1 && { alternatives: [...keys].slice(1) }),
  };
}

const SURAH_ALIASES = {
  9: ["براءه"], 17: ["بني اسراييل"], 32: ["الم السجده"], 35: ["الملايكه"], 40: ["المومن"],
  41: ["حم السجده"], 47: ["القتال"], 68: ["ن"], 70: ["سال"], 76: ["الدهر"], 78: ["عم"],
  94: ["الانشراح"], 96: ["اقرا"], 99: ["الزلزال"], 111: ["تبت", "اللهب"], 112: ["قل هو الله احد"],
};

function buildSurahNames(chapters) {
  return chapters
    .flatMap(({ id, name_arabic: name }) =>
      [plain(name), ...(SURAH_ALIASES[id] ?? [])].map((alias) => ({ id, words: alias.split(" ") })),
    )
    .sort((a, b) => b.words.length - a.words.length);
}

/** Surahs listed after سورة / سورتي / سور, allowing "and" prefixes between names. */
function findNamedSurahs(title, names, bareNameAllowed) {
  const words = plain(title).split(" ");
  const nameAt = (index) => {
    for (const { id, words: name } of names) {
      const matches = (strip) =>
        name.every((w, k) => (k === 0 && strip ? words[index + k]?.replace(/^و/, "") : words[index + k]) === w);
      if (matches(false) || matches(true)) return { id, length: name.length };
    }
    return null;
  };
  const found = [];
  words.forEach((word, i) => {
    if (!/^[وبل]*(سوره|سورتي|سورتا|سور)$/.test(word)) return;
    for (let at = i + 1; at < words.length; ) {
      const hit = nameAt(at);
      if (hit) {
        found.push(hit.id);
        at += hit.length;
      } else if (words[at] === "و") at++;
      else break;
    }
  });
  if (found.length === 0 && bareNameAllowed) {
    const hit = nameAt(0);
    if (hit) found.push(hit.id);
  }
  return [...new Set(found)];
}

function findAyahSpan(title, surah, versesCount) {
  const text = plain(title.replace(/\d{1,2}\s*-\s*\d{1,2}\s*-\s*1[34]\d\d/g, " "));
  const raw = westernDigits(title).replace(/\d{1,2}\s*[-/]\s*\d{1,2}\s*[-/]\s*1[34]\d\d/g, " ");
  const span = raw.match(/(?<!\d)(\d{1,3})\s*[-–]\s*(\d{1,3})(?!\d)/);
  if (!span || !text) return null;
  const [from, to] = [Number(span[1]), Number(span[2])];
  return from >= 1 && from < to && to <= versesCount.get(surah) ? { surah, fromAyah: from, toAyah: to } : null;
}

// Order matters: الفجر, العصر and الجمعة are also surah names, and Friday's name
// appears in the dates of other prayers, so the unambiguous prayers come first.
const PRAYERS = [["maghrib", /مغرب/], ["isha", /عشا/], ["fajr", /فجر/], ["jumuah", /جمعه/], ["eclipse", /كسوف|خسوف/], ["rain", /استسقا/]];
const FEELS = [["moving", /موثر|يبكي|بكا|باكي|مبكي|ابكي/], ["humble", /خاشع|خشوع|اخشع/], ["beautiful", /مميز|رايع|روايع|اروع|بديع|ابداع|جميل|اجمل|ماتع/]];
const MAQAMS = [["bayati", /بيات/], ["hijaz", /حجاز/], ["kurd", /كرد/], ["rast", /رست/], ["nahawand", /نهاوند/], ["saba", /صبا/], ["sikah", /سيكا/], ["iraqi", /عراقي/]];
const ORDINALS = ["الاولي", "الثانيه", "الثالثه", "الرابعه", "الخامسه", "السادسه", "السابعه", "الثامنه", "التاسعه", "العاشره"];
const UNITS = ["الحاديه", ...ORDINALS.slice(1, 9)];

const tagsIn = (text, table) => table.filter(([, pattern]) => pattern.test(text)).map(([tag]) => tag);

function findNight(text) {
  const digits = text.match(/ليل[هت]\s+(\d{1,2})(?!\d)/);
  if (digits && Number(digits[1]) <= 30) return Number(digits[1]);
  const words = text.match(/الليله (\S+)(?: (\S+))?/);
  if (!words) return null;
  const [, first, second] = words;
  const unit = UNITS.indexOf(first) + 1;
  if (unit && /^عشره?$/.test(second ?? "")) return 10 + unit;
  if (unit && second === "والعشرون") return 20 + unit;
  if (first === "العشرون") return 20;
  if (first === "الثلاثون") return 30;
  return ORDINALS.indexOf(first) + 1 || null;
}

const CATEGORY_KINDS = [["monthly-mix", /العقد الاسر/], ["highlight", /روايع/], ["dua", /ادعيه/], ["full-night", /ليالي/], ["full-surah", /سور/], ["sermon", /خطب/], ["talk", /محاضرات|كلمات/], ["release", /اصدارات/], ["visit", /زياره/]];

function kindOf(recording) {
  if (recording.section === "quran") return "mushaf";
  const category = plain(recording.paths[0].join(" "));
  const kind = CATEGORY_KINDS.find(([, pattern]) => pattern.test(category))?.[0];
  return kind ?? (recording.section === "prayers" ? "prayer" : "taraweeh");
}

function findDate(recording) {
  const title = westernDigits(recording.title);
  const full = title.match(/(\d{1,2})\s*[-/]\s*(\d{1,2})\s*[-/]\s*(1[34]\d\d)/);
  if (full) return { hijriYear: Number(full[3]), hijriMonth: Number(full[2]), hijriDay: Number(full[1]) };
  const categoryYear = recording.paths[0].join(" ").match(/1[34]\d\d/) ?? title.match(/1[34]\d\d/);
  const groupMonth = recording.group?.match(/شهر (\d+)/);
  return {
    hijriYear: categoryYear ? Number(categoryYear[0]) : null,
    hijriMonth: groupMonth ? Number(groupMonth[1]) : recording.section === "taraweeh" ? 9 : null,
    hijriDay: null,
  };
}

const catalog = JSON.parse(await readFile(path.join(mirrorDir, "catalog.json"), "utf8"));
const { verses } = await cachedJson("quran-verses.json", VERSES_URL);
const { chapters } = await cachedJson("quran-chapters.json", CHAPTERS_URL);
const verseIndex = buildVerseIndex(verses);
const surahNames = buildSurahNames(chapters);
const versesCount = new Map(chapters.map((c) => [c.id, c.verses_count]));

const library = catalog.recordings.map((recording) => {
  const text = plain(recording.title);
  const kind = kindOf(recording);
  const named = findNamedSurahs(recording.title, surahNames, kind === "full-surah" || kind === "mushaf");
  const quoted = kind === "dua" || kind === "sermon" || kind === "talk" ? null : findQuotedVerse(recording.title, verseIndex, named);
  const stated = named.length === 1 ? findAyahSpan(recording.title, named[0], versesCount) : null;
  return {
    id: recording.key,
    kind,
    title: recording.title,
    surahs: named.length > 0 ? named : quoted?.certain ? [quoted.surah] : [],
    verses: stated ? { ...stated, certain: true } : quoted,
    ...findDate(recording),
    night: findNight(text),
    prayer: recording.section === "prayers" ? (tagsIn(text, PRAYERS)[0] ?? null) : null,
    feels: tagsIn(text, FEELS),
    maqams: tagsIn(text, MAQAMS),
    audioUrl: recording.audioUrl,
    videoUrls: recording.embedUrls,
    original: { section: recording.section, path: recording.paths[0], group: recording.group, pageUrl: recording.pageUrl },
  };
});

await writeFile(path.join(mirrorDir, "library.json"), JSON.stringify(library, null, 1));

const sizes = JSON.parse(await readFile(path.join(mirrorDir, "sizes.json"), "utf8"));
const siteRecordings = library
  .filter((entry) => !sizes[entry.audioUrl]?.error)
  .map((entry) => ({
    id: entry.id,
    reciter: RECITER,
    kind: entry.kind,
    title: entry.title,
    surahs: entry.surahs,
    verses: entry.verses?.certain ? [entry.verses.surah, entry.verses.fromAyah, entry.verses.toAyah] : null,
    year: entry.hijriYear,
    month: entry.hijriMonth,
    day: entry.hijriDay,
    night: entry.night,
    prayer: entry.prayer,
    feels: entry.feels,
    set: entry.kind === "mushaf" ? entry.original.path.at(-1) : null,
    audioUrl: entry.audioUrl,
    bytes: sizes[entry.audioUrl]?.bytes ?? null,
    pageUrl: entry.original.pageUrl,
  }));
const siteDataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "recordings");
await mkdir(siteDataDir, { recursive: true });
const siteLines = siteRecordings.map((entry) => JSON.stringify(entry)).join(",\n");
await writeFile(path.join(siteDataDir, `${RECITER}.json`), `[\n${siteLines}\n]\n`);
console.log(`site: ${siteRecordings.length} recordings`);

const summary = {};
for (const entry of library) {
  const row = (summary[entry.kind] ??= { total: 0, surah: 0, verse: 0, year: 0, date: 0, prayer: 0, night: 0 });
  row.total++;
  if (entry.surahs.length) row.surah++;
  if (entry.verses?.certain) row.verse++;
  if (entry.hijriYear) row.year++;
  if (entry.hijriDay) row.date++;
  if (entry.prayer) row.prayer++;
  if (entry.night) row.night++;
}
console.table(summary);
