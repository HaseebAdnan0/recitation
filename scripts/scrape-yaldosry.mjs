// Mirror the recordings on yaldosry.com (used with the owner's permission).
//
//   node scripts/scrape-yaldosry.mjs catalog  <outDir>   crawl the site's own section/category tree
//   node scripts/scrape-yaldosry.mjs sizes    <outDir>   HEAD every audio file and total the bytes
//   node scripts/scrape-yaldosry.mjs download <outDir>   fetch the audio
//
// Every phase resumes: finished pages and files are skipped on a re-run.
// `catalog.json` keeps the source's structure and Arabic titles verbatim.

import { createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const ORIGIN = "https://yaldosry.com";
const SECTIONS = ["prayers", "taraweeh", "quran", "miscellanies", "editions"];
const USER_AGENT = "Mozilla/5.0 (compatible; recitation-archiver/1.0)";
const PAGE_CONCURRENCY = 3;
const DOWNLOAD_CONCURRENCY = 4;
const PAGE_DELAY_MS = 150;
const MAX_ATTEMPTS = 4;
const REQUEST_TIMEOUT_MS = 30_000;
const DOWNLOAD_TIMEOUT_MS = 30 * 60_000;

const [command, outArg] = process.argv.slice(2);
if (!["catalog", "sizes", "download"].includes(command) || !outArg) {
  console.error("Usage: node scripts/scrape-yaldosry.mjs <catalog|sizes|download> <outDir>");
  process.exit(1);
}
const outDir = path.resolve(outArg);
const pagesDir = path.join(outDir, "pages");
const catalogPath = path.join(outDir, "catalog.json");
const sizesPath = path.join(outDir, "sizes.json");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry(label, run) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (error.permanent || attempt === MAX_ATTEMPTS) {
        throw new Error(`${label}: ${error.message}`, { cause: error });
      }
      await sleep(1000 * 2 ** attempt);
    }
  }
}

function assertOk(res) {
  if (res.ok) return;
  const error = new Error(`HTTP ${res.status}`);
  error.permanent = res.status >= 400 && res.status < 500 && res.status !== 429;
  throw error;
}

async function runPool(items, concurrency, worker) {
  let next = 0;
  const lanes = Array.from({ length: concurrency }, async () => {
    while (next < items.length) {
      const index = next++;
      await worker(items[index], index);
    }
  });
  await Promise.all(lanes);
}

async function fetchPage(url) {
  const cacheName = `${url.slice(ORIGIN.length + 1).replace(/[^\w-]+/g, "_")}.html`;
  const cachePath = path.join(pagesDir, cacheName);
  if (existsSync(cachePath)) return readFile(cachePath, "utf8");
  const html = await withRetry(url, async () => {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    assertOk(res);
    return res.text();
  });
  await writeFile(cachePath, html);
  await sleep(PAGE_DELAY_MS);
  return html;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

function toText(html) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x([\da-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, " ")
    .trim();
}

function mainContent(html) {
  const start = html.indexOf('id="page-header"');
  const end = html.indexOf('id="app-download"', start);
  return html.slice(start, end === -1 ? undefined : end);
}

function pageTitle(main) {
  const h2 = main.match(/<h2 class="title">([\s\S]*?)<\/h2>/)?.[1] ?? "";
  return toText(h2.replace(/<small>[\s\S]*?<\/small>/, ""));
}

/** The heading of the box each recording link sits in, e.g. "تلاوات شهر 1" for a month. */
function collectGroups(main, pattern) {
  const groups = new Map();
  let heading = null;
  for (const [, title, href] of main.matchAll(/<h3 class="box-title">([\s\S]*?)<\/h3>|<a\b[^>]*href="([^"]+)"/g)) {
    if (title !== undefined) heading = toText(title);
    const id = href?.match(pattern)?.[1];
    if (id && !groups.has(id)) groups.set(id, heading);
  }
  return groups;
}

/** Every anchor matching `pattern`, with the longest text any of its copies carries. */
function collectLinks(main, pattern) {
  const links = new Map();
  for (const [, href, inner] of main.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const id = href.match(pattern)?.[1];
    if (!id) continue;
    const text = toText(inner);
    if (text.length >= (links.get(id) ?? "").length) links.set(id, text);
  }
  return links;
}

/** Follows `?page=N` links so paginated lists are read in full. */
async function fetchAllPages(url) {
  const first = await fetchPage(url);
  const pageNumbers = [...first.matchAll(/[?&]page=(\d+)/g)].map((m) => Number(m[1]));
  const lastPage = Math.max(1, ...pageNumbers);
  const pages = [first];
  for (let page = 2; page <= lastPage; page++) pages.push(await fetchPage(`${url}?page=${page}`));
  return pages.map(mainContent);
}

async function crawlNode(section, url, trail, sink, linkText = null) {
  let pages;
  try {
    pages = await fetchAllPages(url);
  } catch (error) {
    sink.failures.push({ key: url, error: error.message });
    return { url, title: linkText, unavailable: true, children: [], recordings: [] };
  }
  const ownId = url.match(/\/c\/(\d+)$/)?.[1] ?? null;
  const node = { id: ownId, url, title: pageTitle(pages[0]), children: [], recordings: [] };
  const nextTrail = [...trail, node.title];

  for (const main of pages) {
    const listing = main.replace(/<ol\b[\s\S]*?<\/ol>/, "");
    const breadcrumbs = main.match(/<ol\b[\s\S]*?<\/ol>/)?.[0] ?? "";

    for (const [id, linkText] of collectLinks(listing, new RegExp(`^${ORIGIN}/${section}/c/(\\d+)$`))) {
      if (id === ownId || breadcrumbs.includes(`/c/${id}"`) || sink.visited.has(`${section}/${id}`)) continue;
      sink.visited.add(`${section}/${id}`);
      node.children.push(await crawlNode(section, `${ORIGIN}/${section}/c/${id}`, nextTrail, sink, linkText));
    }
    const recordingPattern = new RegExp(`^${ORIGIN}/${section}/(\\d+)$`);
    const groups = collectGroups(listing, recordingPattern);
    for (const [id, title] of collectLinks(listing, recordingPattern)) {
      const key = `${section}/${id}`;
      node.recordings.push(key);
      const known = sink.recordings.get(key);
      if (known) known.paths.push(nextTrail);
      else sink.recordings.set(key, { key, section, sourceId: Number(id), title, group: groups.get(id) ?? null, pageUrl: `${ORIGIN}/${key}`, paths: [nextTrail] });
    }
  }
  return node;
}

async function readRecording(recording) {
  const main = mainContent(await fetchPage(recording.pageUrl));
  recording.title = pageTitle(main) || recording.title;
  const audioSrc = main.match(/<source\b[^>]*src="([^"]+)"/)?.[1];
  recording.audioUrl = audioSrc ? toText(audioSrc) : null;
  recording.embedUrls = [...main.matchAll(/<iframe\b[^>]*src="([^"]+)"/g)].map((m) => m[1]);
}

async function buildCatalog() {
  await mkdir(pagesDir, { recursive: true });
  const sink = { visited: new Set(), recordings: new Map(), failures: [] };
  const tree = [];
  for (const section of SECTIONS) {
    tree.push({ section, ...(await crawlNode(section, `${ORIGIN}/${section}`, [], sink)) });
    console.log(`${section}: ${sink.recordings.size} recordings listed so far`);
  }

  const recordings = [...sink.recordings.values()];
  const { failures } = sink;
  let done = 0;
  await runPool(recordings, PAGE_CONCURRENCY, async (recording) => {
    try {
      await readRecording(recording);
    } catch (error) {
      failures.push({ key: recording.key, error: error.message });
    }
    if (++done % 250 === 0) console.log(`pages ${done}/${recordings.length}`);
  });

  const catalog = { source: ORIGIN, scrapedAt: new Date().toISOString(), tree, recordings, failures };
  await writeFile(catalogPath, JSON.stringify(catalog, null, 2));
  console.log(`catalog: ${recordings.length} recordings, ${recordings.filter((r) => r.audioUrl).length} with audio, ${failures.length} failures`);
}

async function loadAudioUrls() {
  const { recordings } = JSON.parse(await readFile(catalogPath, "utf8"));
  return [...new Set(recordings.map((r) => r.audioUrl).filter(Boolean))];
}

async function measureSizes() {
  const urls = await loadAudioUrls();
  const sizes = {};
  await runPool(urls, DOWNLOAD_CONCURRENCY, async (url) => {
    try {
      sizes[url] = await withRetry(url, async () => {
        const res = await fetch(url, {
          method: "HEAD",
          headers: { "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        assertOk(res);
        return { bytes: Number(res.headers.get("content-length")) || null, type: res.headers.get("content-type") };
      });
    } catch (error) {
      sizes[url] = { error: error.message };
    }
  });
  await writeFile(sizesPath, JSON.stringify(sizes, null, 2));
  const entries = Object.values(sizes);
  const total = entries.reduce((sum, entry) => sum + (entry.bytes ?? 0), 0);
  console.log(`${urls.length} files, ${(total / 1e9).toFixed(2)} GB, ${entries.filter((e) => e.error).length} errors`);
}

/** Mirrors host + path, so a local file always maps back to its source URL. */
function localPathFor(url) {
  const { hostname, pathname } = new URL(url);
  const safePath = decodeURIComponent(pathname).replace(/[<>:"|?*\\]/g, "_").replace(/\.\.+/g, "_");
  return path.join(outDir, "audio", hostname, safePath);
}

async function downloadFile(url) {
  const target = localPathFor(url);
  if (existsSync(target)) return "skipped";
  await mkdir(path.dirname(target), { recursive: true });
  const partial = `${target}.part`;
  await withRetry(url, async () => {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    assertOk(res);
    if ((res.headers.get("content-type") ?? "").startsWith("text/")) {
      const error = new Error("got a web page instead of audio");
      error.permanent = true;
      throw error;
    }
    await pipeline(Readable.fromWeb(res.body), createWriteStream(partial));
    const expected = Number(res.headers.get("content-length"));
    const { size } = await stat(partial);
    if (expected && size !== expected) throw new Error(`short file: ${size} of ${expected} bytes`);
  }).catch(async (error) => {
    await rm(partial, { force: true });
    throw error;
  });
  await rename(partial, target);
  return "downloaded";
}

async function downloadAll() {
  const urls = await loadAudioUrls();
  const failures = [];
  let done = 0;
  await runPool(urls, DOWNLOAD_CONCURRENCY, async (url) => {
    try {
      await downloadFile(url);
    } catch (error) {
      failures.push({ url, error: error.message });
    }
    if (++done % 50 === 0) console.log(`files ${done}/${urls.length}, ${failures.length} failed`);
  });
  await writeFile(path.join(outDir, "download-failures.json"), JSON.stringify(failures, null, 2));
  console.log(`done: ${urls.length - failures.length} of ${urls.length} files, ${failures.length} failed`);
}

await { catalog: buildCatalog, sizes: measureSizes, download: downloadAll }[command]();
