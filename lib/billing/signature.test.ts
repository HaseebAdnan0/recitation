import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isPaddleSignatureValid } from "@/lib/billing/signature";

const SECRET = "test-secret";
const BODY = '{"event_type":"subscription.created"}';
const NOW_SEC = 1_800_000_000;

function h1(body = BODY, secret = SECRET, ts = NOW_SEC): string {
  return createHmac("sha256", secret).update(`${ts}:${body}`).digest("hex");
}

function isValid(header: string | null, body = BODY): boolean {
  return isPaddleSignatureValid(header, body, SECRET, NOW_SEC * 1000);
}

describe("isPaddleSignatureValid", () => {
  it("accepts Paddle's signature", () => {
    expect(isValid(`ts=${NOW_SEC};h1=${h1()}`)).toBe(true);
  });

  it("accepts any of several signatures while a secret is rotated", () => {
    expect(isValid(`ts=${NOW_SEC};h1=${h1(BODY, "old-secret")};h1=${h1()}`)).toBe(true);
  });

  it("rejects a changed body, another secret and a changed time", () => {
    expect(isValid(`ts=${NOW_SEC};h1=${h1()}`, `${BODY} `)).toBe(false);
    expect(isValid(`ts=${NOW_SEC};h1=${h1(BODY, "other")}`)).toBe(false);
    expect(isValid(`ts=${NOW_SEC + 1};h1=${h1()}`)).toBe(false);
  });

  it("rejects an old signature sent again", () => {
    const old = NOW_SEC - 60;
    expect(isValid(`ts=${old};h1=${h1(BODY, SECRET, old)}`)).toBe(false);
  });

  it("rejects missing and malformed headers", () => {
    for (const header of [null, "", "h1=abc", `ts=${NOW_SEC}`, `ts=${NOW_SEC};h1=`, `ts=soon;h1=${h1()}`]) {
      expect(isValid(header)).toBe(false);
    }
  });
});
