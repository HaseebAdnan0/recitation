import { beforeAll, describe, expect, it } from "vitest";
import { createUser, hasTestDatabase, useTestDatabase } from "@/lib/db/test-database";
import { PLANS } from "@/lib/plans/plans";
import { exportUsage, refundExport, reserveExport } from "@/lib/usage/exports";
import { exportQuotaMessage } from "@/lib/usage/limits";

const MINUTE = 60;

describe("the export limit message", () => {
  it("says what is left and links to the plans", () => {
    expect(exportQuotaMessage(1, 15)).toContain("longer than the 1 minute of exported video");
    expect(exportQuotaMessage(0, 15)).toContain("less than a minute left of your 15 minutes");
    expect(exportQuotaMessage(0, 15)).toContain("pricing page");
  });
});

describe.skipIf(!hasTestDatabase)("exported minutes", () => {
  beforeAll(useTestDatabase);

  it("stops a free account at its limit and gives failed videos back", async () => {
    const free = { id: (await createUser()).id, plan: "free" as const };
    const limitMinutes = PLANS.free.exportMinutes!;
    const first = await reserveExport(free, 10 * MINUTE);
    expect(await reserveExport(free, 6 * MINUTE)).toEqual({ ok: false, remainingMinutes: 5, limitMinutes });
    expect(await exportUsage(free)).toEqual({ usedMinutes: 10, limitMinutes });
    if (first.ok && first.exportId) await refundExport(free.id, first.exportId);
    expect((await reserveExport(free, limitMinutes * MINUTE)).ok).toBe(true);
  });

  it("never limits a paid plan", async () => {
    const pro = { id: (await createUser("pro")).id, plan: "pro" as const };
    expect(await reserveExport(pro, 1000 * MINUTE)).toEqual({ ok: true, exportId: null });
    expect(await exportUsage(pro)).toBeNull();
  });
});
