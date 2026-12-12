import type { PoolConnection } from "mysql2/promise";

/** Make other transactions that lock this user wait, so counting rows before adding one is safe. */
export async function lockUser(conn: PoolConnection, userId: number): Promise<void> {
  await conn.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);
}
