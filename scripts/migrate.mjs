// Apply lib/db/schema.sql to the configured MySQL database.
//
//   npm run db:migrate        (loads .env.local via Node's --env-file)
//
// Idempotent: the schema uses CREATE TABLE IF NOT EXISTS, so re-running is safe.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import mysql from "mysql2/promise";

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.join(here, "..", "lib", "db", "schema.sql");

const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
if (!DB_HOST || !DB_USER || !DB_NAME) {
  console.error(
    "Missing DB config. Set DB_HOST, DB_USER, DB_PASSWORD, DB_NAME in .env.local.",
  );
  process.exit(1);
}

const sql = await readFile(schemaPath, "utf8");

const conn = await mysql.createConnection({
  host: DB_HOST,
  port: DB_PORT ? Number(DB_PORT) : 3306,
  user: DB_USER,
  password: DB_PASSWORD ?? "",
  database: DB_NAME,
  multipleStatements: true,
});

try {
  await conn.query(sql);
  console.log(`Migration applied to ${DB_NAME} on ${DB_HOST}.`);
} finally {
  await conn.end();
}
