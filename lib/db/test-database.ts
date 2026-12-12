// A throwaway database for tests that need real SQL. Those tests are skipped
// unless TEST_DB_PORT points at one:
//
//   docker run --rm -e MARIADB_ROOT_PASSWORD=throwaway -e MARIADB_DATABASE=teams -p 127.0.0.1:33307:3306 mariadb:11.4
//   TEST_DB_PORT=33307 npm test

import { readFile } from "node:fs/promises";
import { issueSession, upsertUser } from "@/lib/auth/server";
import { dbExecute } from "@/lib/db/client";
import type { PaidPlanId } from "@/lib/plans/plans";
import { ensureSubscriptions } from "@/lib/plans/server";

export const hasTestDatabase = Boolean(process.env.TEST_DB_PORT);

const ACCOUNT_TABLES = ["users", "auth_tokens", "sessions"];

/** Point the app at the throwaway database, with only the tables the app doesn't create itself. */
export async function useTestDatabase(): Promise<void> {
  Object.assign(process.env, {
    DB_HOST: "127.0.0.1",
    DB_PORT: process.env.TEST_DB_PORT,
    DB_USER: "root",
    DB_PASSWORD: "throwaway",
    DB_NAME: "teams",
  });
  const schema = await readFile("lib/db/schema.sql", "utf8");
  for (const table of ACCOUNT_TABLES) {
    const create = new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\([\\s\\S]*?;`).exec(schema);
    if (!create) throw new Error(`No ${table} table in the schema`);
    await dbExecute(create[0]);
  }
}

export interface TestUser {
  id: number;
  email: string;
  /** Session cookie value. */
  session: string;
}

let created = 0;

export async function createUser(plan?: PaidPlanId): Promise<TestUser> {
  created += 1;
  const email = `user${created}-${crypto.randomUUID()}@example.com`;
  const id = await upsertUser(email);
  if (plan) await grantPlan(id, plan);
  return { id, email, session: (await issueSession(id)).value };
}

export async function grantPlan(userId: number, plan: PaidPlanId): Promise<void> {
  await ensureSubscriptions();
  await dbExecute(
    "INSERT INTO subscriptions (user_id, plan, source) VALUES (?, ?, 'grant') ON DUPLICATE KEY UPDATE plan = ?, active = 1",
    [userId, plan, plan],
  );
}

export async function endPlan(userId: number): Promise<void> {
  await dbExecute("UPDATE subscriptions SET ends_at = UTC_TIMESTAMP() - INTERVAL 1 SECOND WHERE user_id = ?", [userId]);
}
