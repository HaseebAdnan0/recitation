// Turn the haramain.info mirror into the recordings the site serves.
//
//   node scripts/organize-haramain.mjs <mirrorDir>
//
// Reads <mirrorDir>/pages (see scrape-haramain.mjs) and writes
// data/recordings/haramain.json, newest first, without recordings that the
// other sources already have.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compact } from "../lib/recordings/haramain/compact.ts";
import { parsePost } from "../lib/recordings/haramain/parse.ts";

const MAX_FILE_BYTES = 12_000_000;

const mirrorDir = process.argv[2];
if (!mirrorDir) {
  console.error("Usage: node scripts/organize-haramain.mjs <mirrorDir>");
  process.exit(1);
}
const pagesDir = path.join(mirrorDir, "pages");
const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "recordings");
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

function audioKey(url) {
  try {
    return decodeURIComponent(url).replace(/^https?:\/\/(www\.)?/i, "").toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

const posts = new Map();
for (const file of readdirSync(pagesDir)) {
  for (const post of readJson(path.join(pagesDir, file)).feed.entry ?? []) posts.set(post.id.$t, post);
}
const newestFirst = [...posts.values()].sort((a, b) => Date.parse(b.published.$t) - Date.parse(a.published.$t));

const isSurahKnown = ({ kind, surahs }) => kind === "sermon" || kind === "dua" || surahs.length > 0;
const isFull = (recording) => !recording.reciter.endsWith("-imams") && recording.year !== null && isSurahKnown(recording);
const HAS_AUDIO_FILE = /\.mp3/i;

const usedAudio = new Set(
  ["archive-org.json", "yasser-al-dosari.json"].flatMap((file) => readJson(path.join(dataDir, file)).map(({ audioUrl }) => audioKey(audioUrl))),
);
const tally = { posts: posts.size, full: 0, partly: 0, noAudio: 0, unread: 0, duplicates: 0 };
const recordings = [];
for (const post of newestFirst) {
  const parsed = parsePost(post).map(({ recording }) => recording);
  if (parsed.length === 0) tally[HAS_AUDIO_FILE.test(post.content?.$t ?? "") ? "unread" : "noAudio"]++;
  else tally[parsed.every(isFull) ? "full" : "partly"]++;
  for (const recording of parsed) {
    const key = audioKey(recording.audioUrl);
    if (usedAudio.has(key)) {
      tally.duplicates++;
      continue;
    }
    usedAudio.add(key);
    recordings.push(recording);
  }
}

const { rows, ...names } = compact(recordings);
const lines = rows.map((row) => JSON.stringify(row));
let bytes = JSON.stringify(names).length;
const fitting = lines.findIndex((line) => (bytes += Buffer.byteLength(line) + 2) > MAX_FILE_BYTES);
const kept = fitting === -1 ? lines : lines.slice(0, fitting);
const head = JSON.stringify(names).slice(0, -1);
writeFileSync(path.join(dataDir, "haramain.json"), `${head},"rows":[\n${kept.join(",\n")}\n]}\n`);

const missing = (test) => recordings.filter(test).length;
console.log(tally);
console.log({
  recordings: recordings.length,
  kept: kept.length,
  oldest: recordings[kept.length - 1].id,
  megabytes: (bytes / 1e6).toFixed(1),
  noImam: missing(({ reciter }) => reciter.endsWith("-imams")),
  noSurah: missing((recording) => !isSurahKnown(recording)),
  noYear: missing(({ year }) => year === null),
  ids: new Set(recordings.map(({ id }) => id)).size,
});
