import { beforeAll, describe, expect, it } from "vitest";
import { hasTestDatabase, useTestDatabase } from "@/lib/db/test-database";
import { savedTimings, saveTimings } from "@/lib/recordings/saved-timings";

describe.skipIf(!hasTestDatabase)("saved ayah times", () => {
  beforeAll(useTestDatabase);

  it("keeps the first times found, word by word", async () => {
    const id = `taraweeh/${crypto.randomUUID()}`;
    expect(await savedTimings(id)).toBeNull();
    const raw = [{ text: "قل", startMs: 0, endMs: 300 }];
    const found = { durationMs: 9000, result: { verses: [], provider: "openrouter" as const, raw } };
    await saveTimings(id, found);
    await saveTimings(id, { durationMs: 1, result: null });
    expect(await savedTimings(id)).toEqual(found);
  });

  it("remembers a recording without ayahs", async () => {
    const id = `taraweeh/${crypto.randomUUID()}`;
    await saveTimings(id, { durationMs: 9000, result: null });
    expect(await savedTimings(id)).toEqual({ durationMs: 9000, result: null });
  });
});
