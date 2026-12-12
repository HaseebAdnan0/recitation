import { describe, expect, it } from "vitest";
import { finishFlow, FLOW_TTL_SEC, isSameSecret, pkceChallenge, startFlow } from "@/lib/publish/oauth-flow";

const SECRET = "server-secret";
const USER = 7;

describe("sign-in flow", () => {
  const { state, challenge, cookie } = startFlow(USER, SECRET);

  it("gives back the verifier behind the challenge", () => {
    const verifier = finishFlow({ cookie, state, userId: USER }, SECRET);
    expect(verifier && pkceChallenge(verifier)).toBe(challenge);
  });

  it("uses the S256 challenge of RFC 7636", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("refuses a missing or different state", () => {
    expect(finishFlow({ cookie, state: null, userId: USER }, SECRET)).toBeNull();
    expect(finishFlow({ cookie, state: startFlow(USER, SECRET).state, userId: USER }, SECRET)).toBeNull();
  });

  it("refuses a missing or forged cookie", () => {
    expect(finishFlow({ cookie: undefined, state, userId: USER }, SECRET)).toBeNull();
    expect(finishFlow({ cookie: startFlow(USER, "other").cookie, state, userId: USER }, SECRET)).toBeNull();
  });

  it("refuses another signed-in user", () => {
    expect(finishFlow({ cookie, state, userId: USER + 1 }, SECRET)).toBeNull();
  });

  it("refuses an answer that comes too late", () => {
    const late = Date.now() + FLOW_TTL_SEC * 1000 + 1000;
    expect(finishFlow({ cookie, state, userId: USER }, SECRET, late)).toBeNull();
  });
});

describe("secret comparison", () => {
  it("never matches empty values", () => {
    expect(isSameSecret("", "")).toBe(false);
    expect(isSameSecret(null, undefined)).toBe(false);
    expect(isSameSecret("abc", "abcd")).toBe(false);
    expect(isSameSecret("abc", "abc")).toBe(true);
  });
});
