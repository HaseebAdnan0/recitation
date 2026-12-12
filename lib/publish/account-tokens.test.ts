import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canEncryptTokens, decryptTokens, encryptTokens } from "@/lib/publish/account-tokens";

const TOKENS = { refreshToken: "refresh-me" };
const OWNER = "1:youtube:UC1";

describe("saved token encryption", () => {
  beforeEach(() => {
    vi.stubEnv("SOCIAL_TOKENS_KEY", "a".repeat(32));
    vi.stubEnv("SOCIAL_TOKENS_KEY_2", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("opens what it encrypted and hides the token", () => {
    const encrypted = encryptTokens(TOKENS, OWNER);
    expect(encrypted.keyVersion).toBe(1);
    expect(Buffer.from(encrypted.tokens, "base64url").toString("latin1")).not.toContain("refresh-me");
    expect(decryptTokens(encrypted, OWNER)).toEqual(TOKENS);
  });

  it("never encrypts the same tokens to the same text", () => {
    expect(encryptTokens(TOKENS, OWNER).tokens).not.toBe(encryptTokens(TOKENS, OWNER).tokens);
  });

  it("stays shut for another row", () => {
    expect(decryptTokens(encryptTokens(TOKENS, OWNER), "2:youtube:UC1")).toBeNull();
  });

  it("stays shut with another key", () => {
    const encrypted = encryptTokens(TOKENS, OWNER);
    vi.stubEnv("SOCIAL_TOKENS_KEY", "b".repeat(32));
    expect(decryptTokens(encrypted, OWNER)).toBeNull();
  });

  it("moves to a new key and still opens the old one", () => {
    const old = encryptTokens(TOKENS, OWNER);
    vi.stubEnv("SOCIAL_TOKENS_KEY_2", "c".repeat(32));
    expect(encryptTokens(TOKENS, OWNER).keyVersion).toBe(2);
    expect(decryptTokens(old, OWNER)).toEqual(TOKENS);
  });

  it("refuses a missing or short key", () => {
    vi.stubEnv("SOCIAL_TOKENS_KEY", "short");
    expect(canEncryptTokens()).toBe(false);
    expect(() => encryptTokens(TOKENS, OWNER)).toThrow();
  });
});
