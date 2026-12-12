import { describe, expect, it } from "vitest";
import { accountStatuses, limitMessage } from "@/lib/publish/accounts";

const NOW = Date.UTC(2026, 11, 12);
const PAST = new Date(NOW - 1);
const FUTURE = new Date(NOW + 1);

describe("account statuses", () => {
  it("keeps only the oldest accounts usable after a downgrade", () => {
    expect(accountStatuses([null, FUTURE, null], 1, NOW)).toEqual(["ready", "over-limit", "over-limit"]);
  });

  it("allows every account within the limit", () => {
    expect(accountStatuses([null, FUTURE], 3, NOW)).toEqual(["ready", "ready"]);
  });

  it("does not let a newer account replace an expired one", () => {
    expect(accountStatuses([PAST, null], 1, NOW)).toEqual(["expired", "over-limit"]);
  });
});

describe("limit message", () => {
  it("counts accounts", () => {
    expect(limitMessage("youtube", 1)).toContain("1 YouTube account.");
    expect(limitMessage("instagram", 3)).toContain("3 Instagram accounts.");
  });
});
