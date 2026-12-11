// Mirror the metadata of archive.org's yearly Quran recitations. No audio is downloaded.
//
//   node scripts/scrape-archive-org.mjs <mirrorDir>
//
// Saves one JSON file per archive.org item under <mirrorDir>/items, exactly as
// archive.org returns it. Items already saved are skipped, so a run can resume.

import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import https from "node:https";
import path from "node:path";
import { RECITER_SETS } from "./archive-org-sets.mjs";

const TIMEOUT_MS = 60_000;
const ATTEMPTS = 4;
const CONCURRENCY = 5;
const FIRST_YEAR = 1407;
const LAST_YEAR = 1447;
const SEARCH_ROWS = 1000;
/** Uploads of single Ramadan nights, whose files name the imam. */
const NIGHTS_QUERY = "mediatype:audio AND title:(ramadan OR ramadhaan OR night) AND title:(taraweeh OR traweeh OR tahajjud)";
const NIGHT_TITLE = /^Ramadh?aa?n .*(Taraweeh|Traweeh|Tahajjud)|^(Makkah|Madeenah) (Taraweeh|Tahajjud) 14\d\d Night/i;

const mirrorDir = process.argv[2];
if (!mirrorDir) {
  console.error("Usage: node scripts/scrape-archive-org.mjs <mirrorDir>");
  process.exit(1);
}
const itemsDir = path.join(mirrorDir, "items");

function request(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: TIMEOUT_MS }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve(body));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timed out")));
  });
}

async function getJson(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      return JSON.parse(await request(url));
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
    }
  }
}

async function findNightItems() {
  const ids = [];
  for (let page = 1; ; page++) {
    const url = new URL("https://archive.org/advancedsearch.php");
    url.searchParams.set("q", NIGHTS_QUERY);
    url.searchParams.append("fl[]", "identifier");
    url.searchParams.append("fl[]", "title");
    url.searchParams.append("sort[]", "identifier asc");
    url.searchParams.set("rows", String(SEARCH_ROWS));
    url.searchParams.set("page", String(page));
    url.searchParams.set("output", "json");
    const { docs, numFound } = (await getJson(url)).response;
    ids.push(...docs.filter((doc) => NIGHT_TITLE.test(doc.title)).map((doc) => doc.identifier));
    if (docs.length === 0 || page * SEARCH_ROWS >= numFound) return ids;
  }
}

function mosqueYearItems() {
  const ids = [];
  for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) {
    for (const place of ["Makkah", "Madeenah", "Madinah"]) {
      ids.push(`${place}Taraweeh${year}`, `${place}Taraweeh${year}_201704`, `${place}TaraweehTahajjud${year}`, `${place}_Tarawih_${year}`);
    }
  }
  return [...ids, "MakkahTaraweeh14161", "MakkahTaraweeh14290", "MakkahTaraweeeh1439", "MakkahTaraweeh1446fixed"];
}

async function saveItem(id) {
  const file = path.join(itemsDir, `${id}.json`);
  if (existsSync(file)) return;
  const item = await getJson(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  if (item.files) await writeFile(file, JSON.stringify(item));
}

await mkdir(itemsDir, { recursive: true });
const nightItems = await findNightItems();
const queue = [...new Set([...mosqueYearItems(), ...RECITER_SETS.map((set) => set.item), ...nightItems])];
console.log(`${queue.length} items (${nightItems.length} nights)`);
const failures = [];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length > 0) {
      const id = queue.shift();
      await saveItem(id).catch((error) => failures.push(`${id}: ${error.message}`));
    }
  }),
);
console.log(`done, ${failures.length} failures`, failures);
