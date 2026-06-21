// ─────────────────────────────────────────────────────────────────────────
// MySQL connection pool + small query helpers — SERVER ONLY.
// Never import this from a Client Component; it pulls in `mysql2` and reads
// secret env. The app degrades gracefully when the DB is not configured:
// `isDbConfigured()` lets routes return a clean "disabled" response.
//
// On Hostinger the app and DB share a host, so DB_HOST is `localhost`. For
// local dev, point DB_HOST at the Remote MySQL host (srv2092.hstgr.io) after
// whitelisting your IP in hPanel → Databases → Remote MySQL.
// ─────────────────────────────────────────────────────────────────────────

import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";

/** Values accepted as bound parameters by `mysql2`'s prepared statements. */
export type SqlParam =
  | string
  | number
  | bigint
  | boolean
  | Date
  | Buffer
  | null;

let pool: Pool | null = null;

/** True when the minimum MySQL env vars are present. */
export function isDbConfigured(): boolean {
  return Boolean(process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME);
}

/** Lazily create (and reuse) the connection pool. */
export function getPool(): Pool {
  if (pool) return pool;
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_HOST || !DB_USER || !DB_NAME) {
    throw new Error(
      "MySQL is not configured. Set DB_HOST, DB_USER, DB_PASSWORD, DB_NAME.",
    );
  }
  pool = mysql.createPool({
    host: DB_HOST,
    port: DB_PORT ? Number(DB_PORT) : 3306,
    user: DB_USER,
    password: DB_PASSWORD ?? "",
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 8,
    charset: "utf8mb4",
    // Treat all DATETIME/TIMESTAMP as UTC so created_at/expires_at are stable
    // regardless of the server's local zone.
    timezone: "Z",
  });
  return pool;
}

/** Run a SELECT and return the rows, typed by the caller. */
export async function dbQuery<T = RowDataPacket>(
  sql: string,
  params: SqlParam[] = [],
): Promise<T[]> {
  const [rows] = await getPool().execute<RowDataPacket[]>(sql, params);
  return rows as T[];
}

/** Run an INSERT/UPDATE/DELETE and return the result header (insertId, etc.). */
export async function dbExecute(
  sql: string,
  params: SqlParam[] = [],
): Promise<ResultSetHeader> {
  const [res] = await getPool().execute<ResultSetHeader>(sql, params);
  return res;
}

/**
 * Run `fn` inside a transaction, committing on success and rolling back on any
 * throw. Used where two writes must agree (e.g. inserting an upvote and bumping
 * the denormalised `upvote_count`).
 */
export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>,
): Promise<T> {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
