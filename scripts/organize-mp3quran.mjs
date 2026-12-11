// Build the mp3quran.net part of the recordings library: one entry per complete
// Quran, from its public v3 API, plus the names of the reciters it adds.
// lib/recordings/catalog.ts lists each Quran's surahs.
//
//   node scripts/organize-mp3quran.mjs

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const API = "https://www.mp3quran.net/api/v3";
const dataFile = (name) => fileURLToPath(new URL(`../data/recordings/${name}`, import.meta.url));

/** Sets missing more surahs than this are left out. */
const MIN_SURAHS = 100;

/** Reciters the library already had, by mp3quran.net id. */
const EXISTING_RECITERS = {
  92: "yasser-al-dosari", 54: "abdulrahman-al-sudais", 31: "saud-al-shuraim", 62: "abdullah-al-juhany",
  102: "maher-al-muaiqly", 217: "bandar-baleelah", 226: "khalid-al-ghamdi", 254: "badr-al-turki",
  43: "salah-al-budair", 67: "abdulmohsin-al-qasim", 58: "abdullah-al-buayjan", 74: "ali-al-hudhaify",
  205: "ahmad-al-hudhaify", 137: "ahmad-talib-hameed", 159: "khalid-al-muhanna", 229: "muhammad-khalil-al-qari",
  109: "muhammad-ayyub", 21181: "muhammad-barhaji", 21136: "abdullah-al-qarafi", 86: "nasser-al-qatami",
  20: "khalid-al-jaleel", 107: "muhammad-al-luhaidan", 21201: "asim-al-luhaidan", 236: "abdulrahman-al-majid",
  287: "abdulrahman-al-shahat", 108: "muhammad-al-muhaisni", 64: "abdulrashid-sufi", 76: "abdullah-ali-jabir",
};

/** Better-known spellings of names the API misspells. */
const NAMES = {
  4: "Abu Bakr Al-Shatri", 12: "Idris Abkar", 14: "Yassin Al-Jazairi", 16: "Laayoun El Kouchi", 46: "Salah Bukhatir",
  59: "Abdullah Al-Matrood", 60: "Abdullah Basfar", 89: "Hani Ar-Rifai", 106: "Muhammad Al-Tablawi",
  111: "Muhammad Jibreel", 112: "Muhammad Siddiq Al-Minshawi", 118: "Mahmoud Khalil Al-Husary",
  121: "Mahmoud Ali Al-Banna", 123: "Mishary Alafasy", 129: "Muftah Al-Sultany", 160: "Adel Al-Kalbani",
  221: "Raad Al-Kurdi", 259: "Ahmad Al-Nufais",
};

const STYLES = [[/mojawwad/i, "Mujawwad"], [/mo'lim/i, "Teaching"], [/featured/i, "Featured"], [/1387/, "Recorded 1387 H"], [/./, "Murattal"]];

// Order matters: the longer chains of narration contain the shorter ones.
const RIWAYAT = [
  [/albizi and qunbol/i, "Al-Bazzi and Qunbul from Ibn Kathir"],
  [/aldorai.*kisa/i, "Ad-Duri from Al-Kisai"],
  [/asbahani/i, "Warsh from Nafi (Al-Asbahani)"],
  [/alazraq/i, "Warsh from Nafi (Al-Azraq)"],
  [/warsh/i, "Warsh from Nafi"],
  [/qalon|قالون/i, "Qalun from Nafi"],
  [/aldori a'n abi amr|الدوري عن أبي عمرو/i, "Ad-Duri from Abu Amr"],
  [/assosi/i, "As-Susi from Abu Amr"],
  [/thakwan/i, "Ibn Dhakwan from Ibn Amir"],
  [/hesham/i, "Hisham from Ibn Amir"],
  [/sho'bah|شعبة/i, "Shubah from Asim"],
  [/jammaz/i, "Ibn Jammaz from Abu Jafar"],
  [/khalaf/i, "Khalaf from Hamzah"],
  [/albizi/i, "Al-Bazzi from Ibn Kathir"],
  [/qunbol/i, "Qunbul from Ibn Kathir"],
  [/rowis and rawh/i, "Ruways and Rawh from Yaqub"],
  [/hafs|حفص/i, "Hafs from Asim"],
];

async function getJson(path) {
  const res = await fetch(`${API}/${path}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

const firstMatch = (table, name) => table.find(([pattern]) => pattern.test(name))?.[1];

function setName(name) {
  const riwayah = firstMatch(RIWAYAT, name);
  if (!riwayah) throw new Error(`Unknown riwayah: ${name}`);
  return `${riwayah}, ${firstMatch(STYLES, name)}`;
}

const [{ reciters }, timed] = await Promise.all([getJson("reciters?language=eng"), getJson("ayat_timing/reads")]);
const timingsIdByFolder = new Map(timed.map((read) => [read.folder_url, read.id]));

const sets = reciters.flatMap(({ id, moshaf }) =>
  moshaf
    .filter((m) => m.surah_total >= MIN_SURAHS)
    .map((m) => ({
      id: m.id,
      reciter: EXISTING_RECITERS[id] ?? `mp3quran-${id}`,
      set: setName(m.name),
      folderUrl: m.server,
      surahs: m.surah_list.split(",").map(Number),
      timingsId: timingsIdByFolder.get(m.server) ?? null,
    })),
);

const reciterNames = Object.fromEntries(
  reciters
    .filter(({ id }) => sets.some((set) => set.reciter === `mp3quran-${id}`))
    .map(({ id, name }) => [`mp3quran-${id}`, NAMES[id] ?? name.replace(/\s+/g, " ").trim()]),
);

writeFileSync(dataFile("mp3quran-reciters.json"), `${JSON.stringify(reciterNames, null, 1)}\n`);
writeFileSync(dataFile("mp3quran.json"), `[\n${sets.map((set) => JSON.stringify(set)).join(",\n")}\n]\n`);
const surahs = sets.reduce((sum, set) => sum + set.surahs.length, 0);
console.log(`${sets.length} Qurans, ${surahs} surahs, ${sets.filter((s) => s.timingsId).length} Qurans with ayah timings.`);
