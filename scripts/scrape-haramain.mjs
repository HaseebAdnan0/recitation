// Mirror haramain.info's feed: every prayer from Makkah and Madinah. No audio is downloaded.
//
//   node scripts/scrape-haramain.mjs <mirrorDir>
//
// Saves the feed pages under <mirrorDir>/pages, exactly as Blogger returns them.
// Pages already saved are skipped, so a run can resume. A later run also saves the
// posts published since, as <mirrorDir>/pages/new-<time>-<page>.json.

import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const FEED_URL = "http://www.haramain.info/feeds/posts/default";
const PAGE_SIZE = 150;
const DELAY_MS = 300;
const TIMEOUT_MS = 90_000;
const ATTEMPTS = 4;

const mirrorDir = process.argv[2];
if (!mirrorDir) {
  console.error("Usage: node scripts/scrape-haramain.mjs <mirrorDir>");
  process.exit(1);
}
const pagesDir = path.join(mirrorDir, "pages");

async function getPage(startIndex) {
  const url = `${FEED_URL}?alt=json&max-results=${PAGE_SIZE}&start-index=${startIndex}`;
  for (let attempt = 1; ; attempt++) {
    await sleep(DELAY_MS * attempt ** 2);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
    }
  }
}

const entriesOf = (page) => page.feed.entry ?? [];
const save = (name, page) => writeFile(path.join(pagesDir, name), JSON.stringify(page));

async function savedPostIds() {
  const ids = new Set();
  for (const name of await readdir(pagesDir)) {
    const page = JSON.parse(await readFile(path.join(pagesDir, name), "utf8"));
    for (const entry of entriesOf(page)) ids.add(entry.id.$t);
  }
  return ids;
}

async function saveNewPosts(savedIds) {
  const runTime = Date.now();
  for (let startIndex = 1; ; startIndex += PAGE_SIZE) {
    const page = await getPage(startIndex);
    const entries = entriesOf(page);
    if (entries.some((entry) => !savedIds.has(entry.id.$t))) await save(`new-${runTime}-${startIndex}.json`, page);
    if (entries.length === 0 || entries.some((entry) => savedIds.has(entry.id.$t))) return;
  }
}

await mkdir(pagesDir, { recursive: true });
const savedIds = await savedPostIds();
if (savedIds.size > 0) await saveNewPosts(savedIds);

const failures = [];
const total = Number((await getPage(1)).feed.openSearch$totalResults.$t);
for (let startIndex = 1; startIndex <= total; startIndex += PAGE_SIZE) {
  const name = `${String(startIndex).padStart(5, "0")}.json`;
  if (existsSync(path.join(pagesDir, name))) continue;
  try {
    await save(name, await getPage(startIndex));
  } catch (error) {
    failures.push(`${startIndex}: ${error.message}`);
  }
}
console.log(`done, ${total} posts, ${failures.length} failed pages`, failures);
