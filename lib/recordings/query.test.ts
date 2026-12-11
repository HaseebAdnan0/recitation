import { describe, expect, it } from "vitest";
import { PAGE_SIZE, queryRecordings, searchKey } from "@/lib/recordings/query";
import type { Recording, RecordingFilters } from "@/lib/recordings/types";

function recording(patch: Partial<Recording>): Recording {
  return {
    id: "taraweeh/1",
    reciter: "yasser-al-dosari",
    kind: "highlight",
    title: "تلاوة",
    surahs: [],
    verses: null,
    year: null,
    month: null,
    day: null,
    night: null,
    prayer: null,
    set: null,
    audioUrl: "https://media.altilawat.com/1.mp3",
    bytes: null,
    pageUrl: "https://yaldosry.com/taraweeh/1",
    ...patch,
  };
}

const ids = (all: Recording[], filters: RecordingFilters = {}, { search = "", page = 1 } = {}) =>
  queryRecordings(all, { filters, search, page }).results.map((r) => r.id);

describe("searchKey", () => {
  it("ignores diacritics and alef forms", () => {
    expect(searchKey("{ إِنَّ الْحَسَنَاتِ }")).toBe("ان الحسنات");
  });
});

describe("queryRecordings", () => {
  it("shows every type until one is chosen", () => {
    const all = [recording({ id: "a" }), recording({ id: "b", kind: "prayer" })];
    expect(ids(all)).toEqual(["a", "b"]);
    expect(ids(all, { type: "salah" })).toEqual(["b"]);
  });

  it("filters by reciter", () => {
    const all = [recording({ id: "a" }), recording({ id: "b", reciter: "someone-else" })];
    expect(ids(all, { reciter: "someone-else" })).toEqual(["b"]);
  });

  it("offers only choices that fit the other filters", () => {
    const all = [recording({ year: 1447 }), recording({ reciter: "someone-else", year: 1430 })];
    const { options } = queryRecordings(all, { filters: { reciter: "someone-else" }, page: 1 });
    expect(options.year).toEqual([{ value: "1430", count: 1 }]);
    expect(options.reciter).toHaveLength(2);
  });

  it("finds a surah among several and by English name", () => {
    const all = [recording({ id: "a", surahs: [95, 113] }), recording({ id: "b", surahs: [3] })];
    expect(ids(all, { surah: "113" })).toEqual(["a"]);
    expect(ids(all, {}, { search: "imran" })).toEqual(["b"]);
  });

  it("puts the newest year first and the nights of a year in order", () => {
    const all = [
      recording({ id: "old", year: 1430, night: 1 }),
      recording({ id: "n9", year: 1442, night: 9 }),
      recording({ id: "none", year: 1442 }),
      recording({ id: "n2", year: 1442, night: 2 }),
    ];
    expect(ids(all)).toEqual(["n2", "n9", "none", "old"]);
  });

  it("puts the most liked first, then the newest", () => {
    const all = [recording({ id: "old", year: 1430 }), recording({ id: "liked", year: 1420 }), recording({ id: "new", year: 1447 })];
    const likes = new Map([["liked", { count: 2, mine: false }]]);
    const { results } = queryRecordings(all, { filters: {}, sort: "popular", page: 1, likes });
    expect(results.map((r) => r.id)).toEqual(["liked", "new", "old"]);
  });

  it("pages through the matches", () => {
    const all = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => recording({ id: String(i) }));
    const first = queryRecordings(all, { filters: {}, page: 1 });
    expect(first).toMatchObject({ total: PAGE_SIZE + 1, hasMore: true });
    expect(ids(all, {}, { page: 2 })).toEqual([String(PAGE_SIZE)]);
  });
});
