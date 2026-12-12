import { createRequire } from "node:module";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerData } from "@/lib/billing/owner";
import type { SubscriptionChange } from "@/lib/billing/subscription-change";
import { applySubscriptionChange, paddleSubscription } from "@/lib/billing/subscriptions";

// Runs the real statements on an in-memory SQLite database. Only INSERT IGNORE,
// UTC_TIMESTAMP and dates differ from MySQL here.
interface Sqlite {
  exec(sql: string): void;
  function(name: string, fn: () => string): void;
  prepare(sql: string): { all(...params: unknown[]): unknown[]; run(...params: unknown[]): unknown };
}

const db = vi.hoisted(() => ({ current: null as Sqlite | null }));

vi.mock("@/lib/plans/server", () => ({ ensureSubscriptions: async () => {} }));
vi.mock("@/lib/db/client", () => {
  const prepare = (sql: string) => db.current!.prepare(sql.replace("INSERT IGNORE", "INSERT OR IGNORE"));
  const bind = (params: unknown[]) => params.map((value) => (value instanceof Date ? value.toISOString() : value));
  return {
    dbQuery: async (sql: string, params: unknown[]) => prepare(sql).all(...bind(params)),
    dbExecute: async (sql: string, params: unknown[]) => prepare(sql).run(...bind(params)),
  };
});

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
  DatabaseSync: new (path: string) => Sqlite;
};

const KEY = "key";
const USER = 7;

function change(minute: number, fields: Partial<SubscriptionChange> = {}): SubscriptionChange {
  return {
    subscriptionId: "sub_1",
    customerId: "ctm_1",
    occurredAt: `2026-12-12 10:${String(minute).padStart(2, "0")}:00.000000`,
    plan: "pro",
    active: true,
    endsAt: null,
    customData: ownerData(USER, KEY),
    ...fields,
  };
}

const ENDED = { active: false, endsAt: new Date("2020-01-01T00:00:00Z") };

async function apply(...changes: SubscriptionChange[]) {
  for (const next of changes) await applySubscriptionChange(next, KEY);
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  db.current = new DatabaseSync(":memory:");
  db.current.function("UTC_TIMESTAMP", () => new Date().toISOString());
  db.current.exec(`CREATE TABLE subscriptions (
    user_id INTEGER, plan TEXT, source TEXT, active INTEGER DEFAULT 1, ends_at TEXT, paddle_customer_id TEXT,
    paddle_subscription_id TEXT UNIQUE, paddle_occurred_at TEXT, PRIMARY KEY (user_id, source))`);
});

describe("applySubscriptionChange", () => {
  it("stores a purchase and later changes", async () => {
    await apply(change(1), change(2, { plan: "team" }));
    expect(await paddleSubscription(USER)).toMatchObject({ plan: "team", active: true, subscriptionId: "sub_1" });
  });

  it("ignores repeated and older events", async () => {
    await apply(change(3, { plan: "team" }), change(3, { active: false }), change(1));
    expect(await paddleSubscription(USER)).toMatchObject({ plan: "team", active: true });
  });

  it("stays ended when the cancellation arrives before an older update", async () => {
    await apply(change(1), change(5, ENDED), change(4));
    expect(await paddleSubscription(USER)).toBeNull();
  });

  it("keeps a paused subscription, so a second one can't be bought", async () => {
    await apply(change(1), change(2, { active: false }));
    expect(await paddleSubscription(USER)).toMatchObject({ active: false });
  });

  it("replaces an ended subscription, whose late events no longer count", async () => {
    const second = { subscriptionId: "sub_2", plan: "team" as const };
    await apply(change(1), change(2, ENDED), change(3, second), change(4, ENDED));
    expect(await paddleSubscription(USER)).toMatchObject({ plan: "team", subscriptionId: "sub_2", active: true });
  });

  it("finds a known subscription without custom data, and keeps its plan when the price is unknown", async () => {
    await apply(change(1), change(2, { plan: null, customData: null, endsAt: new Date("2099-01-01T00:00:00Z") }));
    const stored = await paddleSubscription(USER);
    expect(stored?.plan).toBe("pro");
    expect(stored?.endsAt).not.toBeNull();
  });

  it("stores nothing for an unknown user, a forged user or an unknown price", async () => {
    await apply(
      change(1, { customData: null }),
      change(1, { customData: { user_id: String(USER), signature: "00" } }),
      change(1, { plan: null }),
    );
    expect(await paddleSubscription(USER)).toBeNull();
  });
});
