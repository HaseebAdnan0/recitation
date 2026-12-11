// Turn the archive.org mirror into the recordings the site serves.
//
//   node scripts/organize-archive-org.mjs <mirrorDir>
//
// Reads <mirrorDir>/items (see scrape-archive-org.mjs) and writes
// data/recordings/archive-org.json: complete yearly Qurans, then single nights.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RECITER_SETS } from "./archive-org-sets.mjs";

const CHAPTERS_URL = "https://api.quran.com/api/v4/chapters?language=ar";
const RAMADAN = 9;
const SURAH_COUNT = 114;

const mirrorDir = process.argv[2];
if (!mirrorDir) {
  console.error("Usage: node scripts/organize-archive-org.mjs <mirrorDir>");
  process.exit(1);
}
const itemsDir = path.join(mirrorDir, "items");

function plain(text) {
  return text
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

async function loadSurahNames() {
  const file = path.join(mirrorDir, "quran-chapters.json");
  if (!existsSync(file)) {
    const res = await fetch(CHAPTERS_URL);
    if (!res.ok) throw new Error(`${CHAPTERS_URL}: HTTP ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, "utf8"))
    .chapters.map(({ id, name_arabic: name }) => ({ id, name: plain(name) }))
    .sort((a, b) => b.name.length - a.name.length);
}

const surahNames = await loadSurahNames();

/** From a leading number ("002.mp3") or an Arabic name ("سورة البقرة …"). */
function surahOf(fileName) {
  const number = Number(fileName.match(/^\D?(\d{2,3})(?!\d)/)?.[1]);
  if (number >= 1 && number <= SURAH_COUNT) return number;
  const named = plain(fileName).match(/^سوره (.+)/)?.[1];
  return surahNames.find(({ name }) => named === name || named?.startsWith(`${name} `))?.id ?? null;
}

const items = new Map(
  readdirSync(itemsDir).map((file) => [
    path.basename(file, ".json"),
    JSON.parse(readFileSync(path.join(itemsDir, file), "utf8")),
  ]),
);

const audioFiles = (item) => item.files.filter((f) => f.source === "original" && /\.mp3$/i.test(f.name) && f.private !== "true");
const firstText = (value) => [value ?? ""].flat().join("/");

function toRecording(itemId, file, fields) {
  const encodedName = file.name.split("/").map(encodeURIComponent).join("/");
  return {
    id: `archive/${itemId}/${file.name}`,
    surahs: [],
    verses: null,
    month: RAMADAN,
    day: null,
    night: null,
    prayer: null,
    feels: [],
    set: null,
    ...fields,
    audioUrl: `https://archive.org/download/${encodeURIComponent(itemId)}/${encodedName}`,
    bytes: Number(file.size) || null,
    pageUrl: `https://archive.org/details/${encodeURIComponent(itemId)}`,
  };
}

function surahFiles(itemId) {
  const bySurah = new Map();
  for (const file of audioFiles(items.get(itemId))) {
    const surah = surahOf(file.name);
    if (surah && !bySurah.has(surah)) bySurah.set(surah, file);
  }
  return bySurah;
}

function quranRecordings(itemId, reciter, title, year) {
  return [...surahFiles(itemId)]
    .sort(([a], [b]) => a - b)
    .map(([surah, file]) => toRecording(itemId, file, { reciter, kind: "mushaf", title, surahs: [surah], year }));
}

const MOSQUES = {
  makkah: { reciter: "makkah-imams", label: "Makkah", item: /^Makkah_?Tara?w(?:e+|i)h(?:Tahajjud)?_?(14\d\d)/ },
  madinah: { reciter: "madinah-imams", label: "Madinah", item: /^Mad(?:ee|i)nah_?Tara?w(?:e+|i)h(?:Tahajjud)?_?(14\d\d)/ },
};

/** For each mosque and year, the upload holding the most surahs. */
function mosqueQurans() {
  const recordings = [];
  for (const { reciter, label, item: pattern } of Object.values(MOSQUES)) {
    const best = new Map();
    for (const id of items.keys()) {
      const year = Number(id.match(pattern)?.[1]);
      if (!year) continue;
      const size = surahFiles(id).size;
      const fixed = id.endsWith("fixed");
      const previous = best.get(year);
      if (size > 0 && (!previous || size > previous.size || (fixed && size === previous.size))) best.set(year, { id, size });
    }
    const years = [...best.keys()].sort((a, b) => b - a);
    for (const year of years) recordings.push(...quranRecordings(best.get(year).id, reciter, `${label} Taraweeh`, year));
    console.log(label, years.map((y) => `${y}:${best.get(y).size}`).join(" "));
  }
  return recordings;
}

/** Tested against the credited name with everything but letters removed. */
const IMAMS = [
  ["yasser-al-dosari", /dos+ary/],
  ["abdulrahman-al-sudais", /sudais/],
  ["saud-al-shuraim", /shuraim/],
  ["abdullah-al-juhany", /juhany/],
  ["maher-al-muaiqly", /muayqali/],
  ["bandar-baleelah", /baleela/],
  ["khalid-al-ghamdi", /ghamdi/],
  ["al-waleed-al-shamsan", /shamsaan/],
  ["badr-al-turki", /turki/],
  ["hassan-bukhari", /bukhari/],
  ["salah-al-budair", /budayr|bduayr|budyar/],
  ["abdulmohsin-al-qasim", /qaasim/],
  ["abdullah-al-buayjan", /buayja/],
  ["ahmad-al-hudhaify", /ah(a?)m[ae]d.*(hudha|huhda)/],
  ["ali-al-hudhaify", /hudhaify/],
  ["ahmad-talib-hameed", /hameed|taa?lib/],
  ["hussain-al-sheikh", /hussainaalash/],
  ["khalid-al-muhanna", /muha?nna/],
  ["muhammad-khalil-al-qari", /khaleelalqa/],
  ["salah-ba-uthman", /bauthmaan/],
  ["muhammad-ayyub", /ayoob/],
  ["muhammad-barhaji", /barhaji/],
  ["mahmoud-al-qari", /mahmoodalqari/],
  ["abdullah-al-qarafi", /qur+aa?f/],
];
/** His nights are already in the library from his own site. */
const COVERED_ELSEWHERE = "yasser-al-dosari";

function imamsIn(credit) {
  const names = credit.split("/").map((name) => name.toLowerCase().replace(/[^a-z]/g, ""));
  return [...new Set(names.map((name) => IMAMS.find(([, pattern]) => pattern.test(name))?.[0]).filter(Boolean))];
}

const ORDER_WORDS = [["first", /1st|first/i], ["second", /2nd|second/i], ["middle", /middle/i], ["last", /last/i], ["third", /3rd|third/i]];
/** The most rakahs one imam leads; a larger number is a misread file name. */
const MAX_RAKAHS = 20;
const COUNT_WORDS = { two: 2, four: 4, six: 6, eight: 8, ten: 10 };

/** "first 10 rakahs" from any of the uploader's spellings. */
function partOf(name) {
  const order = ORDER_WORDS.find(([, pattern]) => pattern.test(name.replace(/^\d+(st|nd|rd|th)/i, "")))?.[0];
  const count = name.match(/(?:1st|2nd|3rd|first|second|third|middle|last)\s*0?(\d+|two|four|six|eight|ten)/i)?.[1].toLowerCase();
  const rakahs = COUNT_WORDS[count] ?? Number(count);
  return order && rakahs <= MAX_RAKAHS ? `${order} ${rakahs} rakahs` : null;
}

function serviceOf(text) {
  if (/khata?m|dua/i.test(text)) return "Khatm dua";
  if (/witr/i.test(text)) return "Witr";
  if (/tahajjud/i.test(text)) return "Tahajjud";
  return /tarawe|trawe/i.test(text) ? "Taraweeh" : null;
}

function mosqueIn(text) {
  if (/makkah/i.test(text)) return MOSQUES.makkah;
  return /mad(ee|i)nah|MN\./i.test(text) ? MOSQUES.madinah : null;
}
const firstMatch = (texts, read) => texts.map(read).find(Boolean) ?? null;

function readNight(item, file) {
  const texts = [file.name, firstText(file.title), firstText(item.metadata.title)];
  const mosque = firstMatch(texts, mosqueIn);
  const service = firstMatch(texts, serviceOf);
  const year = Number(firstMatch(texts, (t) => t.match(/14[0-4]\d/)?.[0]));
  const night = Number(
    firstMatch(texts, (t) => (t.match(/Night_?(\d{1,2})(?!\d)/i) ?? t.match(/^(\d{1,2})(?:st|nd|rd|th)?\s*ramadan/i) ?? t.match(/Ramadh?aa?n (\d{1,2})(?!\d)/i))?.[1]),
  );
  if (!mosque || !service || !year || !night || night > 30) return null;
  const credited = firstText(file.artist ?? file.creator);
  const imams = imamsIn(credited);
  const named = imams.length > 0 ? imams : imamsIn(texts.slice(0, 2).join(" "));
  return { mosque, service, year, night, part: partOf(file.name), reciter: named.length === 1 ? named[0] : mosque.reciter };
}

/** The same recitation is uploaded whole, without takbeers, live and at 32 kbps. */
function copyRank(name) {
  return (/\d+kbps/i.test(name) ? 4 : 0) + (/no[_ ]?takbeer|without/i.test(name) ? 2 : 0) + (/live/i.test(name) ? 1 : 0);
}

function copyKey({ mosque, service, year, night, part }, name) {
  const unnamedPart = name.replace(/\.mp3$/i, "").replace(/_?(\d+kbps|no[_ ]?takbeer|live)/gi, "");
  const wholeService = service === "Witr" || service === "Khatm dua";
  return [mosque.label, year, night, service, part ?? (wholeService ? "" : unnamedPart)].join("|");
}

function nightRecordings() {
  const best = new Map();
  for (const [itemId, item] of items) {
    if (!/^Ramadh?aa?n|Night/i.test(firstText(item.metadata.title))) continue;
    if (!/makkah|mad(ee|i)nah|audio/i.test(firstText(item.metadata.title))) continue;
    for (const file of audioFiles(item)) {
      const night = readNight(item, file);
      if (!night || night.reciter === COVERED_ELSEWHERE) continue;
      const key = copyKey(night, file.name);
      const rank = copyRank(file.name);
      if (!best.has(key) || rank < best.get(key).rank) best.set(key, { itemId, file, night, rank });
    }
  }
  return [...best.values()]
    .map(({ itemId, file, night: { mosque, service, year, night, part, reciter } }) =>
      toRecording(itemId, file, {
        reciter,
        kind: service === "Khatm dua" || service === "Witr" ? "dua" : "taraweeh",
        title: [`${mosque.label} ${service}`, part].filter(Boolean).join(", "),
        year,
        night,
      }),
    )
    .sort((a, b) => b.year - a.year || a.night - b.night || a.title.localeCompare(b.title));
}

const qurans = RECITER_SETS.flatMap(({ reciter, year, item }) => quranRecordings(item, reciter, "Taraweeh", year));
const mosques = mosqueQurans();
const nights = nightRecordings();
const all = [...qurans, ...mosques, ...nights];
const siteFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "recordings", "archive-org.json");
writeFileSync(siteFile, `[\n${all.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);

for (const { reciter, year, item } of RECITER_SETS) console.log(reciter, year, surahFiles(item).size);
const counts = {};
for (const { reciter } of nights) counts[reciter] = (counts[reciter] ?? 0) + 1;
console.table(counts);
console.log({ qurans: qurans.length, mosques: mosques.length, nights: nights.length, ids: new Set(all.map((r) => r.id)).size, total: all.length });
