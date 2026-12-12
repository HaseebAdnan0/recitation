import { describe, expect, it } from "vitest";
import { searchCondition } from "@/lib/community/server";

describe("shared recitation search", () => {
  it("needs every word, in the title, reciter or surah name", () => {
    const { sql, args } = searchCondition("baqarah minshawi");
    expect(sql.split(" AND ")).toHaveLength(2);
    expect(sql).toContain("r.surah_number IN (2)");
    expect(args).toEqual(["%baqarah%", "%baqarah%", "%minshawi%", "%minshawi%"]);
  });

  it("treats LIKE wildcards as plain text", () => {
    expect(searchCondition("100%_").args[0]).toBe("%100\\%\\_%");
  });

  it("adds no condition without a search", () => {
    expect(searchCondition("  ")).toEqual({ sql: "", args: [] });
  });
});
