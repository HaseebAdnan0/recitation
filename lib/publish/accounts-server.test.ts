import { beforeAll, describe, expect, it, vi } from "vitest";
import { dbQuery } from "@/lib/db/client";
import { createUser, hasTestDatabase, useTestDatabase } from "@/lib/db/test-database";
import type { PlanId } from "@/lib/plans/plans";
import { accountTokens, deleteAccount, listAccounts, saveAccount, usableAccount } from "@/lib/publish/accounts-server";

function channel(externalId: string, refreshToken = "refresh") {
  return {
    platform: "youtube" as const,
    externalId,
    name: externalId,
    picture: null,
    tokens: { refreshToken },
    scopes: ["upload"],
    expiresAt: null,
  };
}

async function newOwner(plan: PlanId) {
  return { id: (await createUser()).id, plan };
}

describe.skipIf(!hasTestDatabase)("saved accounts", () => {
  beforeAll(async () => {
    vi.stubEnv("SOCIAL_TOKENS_KEY", "k".repeat(32));
    await useTestDatabase();
    return () => vi.unstubAllEnvs();
  });

  it("refuses a new account past the limit but renews a saved one", async () => {
    const user = await newOwner("free");
    expect(await saveAccount(user, channel("UCa"))).toBe(true);
    expect(await saveAccount(user, channel("UCb"))).toBe(false);
    expect(await saveAccount(user, channel("UCa", "renewed"))).toBe(true);

    const { accounts } = await listAccounts(user, "youtube");
    expect(accounts).toHaveLength(1);
    expect(await accountTokens(user.id, "youtube", accounts[0].id)).toEqual({ refreshToken: "renewed" });
  });

  it("holds the limit when accounts are connected at once", async () => {
    const user = await newOwner("free");
    const saved = await Promise.all(["UC1", "UC2", "UC3"].map((id) => saveAccount(user, channel(id))));
    expect(saved.filter(Boolean)).toHaveLength(1);
  });

  it("uses only the oldest accounts after a downgrade", async () => {
    const user = await newOwner("team");
    for (const id of ["UC1", "UC2"]) await saveAccount(user, channel(id));
    const free = { ...user, plan: "free" as const };
    const { accounts } = await listAccounts(free, "youtube");
    expect(accounts.map(({ status }) => status)).toEqual(["ready", "over-limit"]);
    expect(await usableAccount(free, "youtube", accounts[1].id)).toBeNull();
  });

  it("keeps accounts and tokens from other users", async () => {
    const [owner, other] = [await newOwner("free"), await newOwner("free")];
    await saveAccount(owner, channel("UC1"));
    const { accounts } = await listAccounts(owner, "youtube");
    expect(JSON.stringify(accounts)).not.toContain("tokens");
    expect(await accountTokens(other.id, "youtube", accounts[0].id)).toBeNull();
    await deleteAccount(other.id, "youtube", accounts[0].id);
    expect((await listAccounts(owner, "youtube")).accounts).toHaveLength(1);
  });

  it("stores no readable token", async () => {
    const user = await newOwner("free");
    await saveAccount(user, channel("UC1", "plain-secret"));
    const rows = await dbQuery("SELECT * FROM social_accounts WHERE user_id = ?", [user.id]);
    expect(JSON.stringify(rows)).not.toContain("plain-secret");
  });
});
