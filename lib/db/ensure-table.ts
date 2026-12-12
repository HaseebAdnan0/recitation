import { dbExecute } from "@/lib/db/client";

const ready = new Map<string, Promise<unknown>>();

/** Run a repeatable CREATE or ALTER TABLE once per server process, so a deploy needs no manual migration. */
export function ensureTable(createSql: string): Promise<unknown> {
  const running =
    ready.get(createSql) ??
    dbExecute(createSql).catch((err) => {
      ready.delete(createSql);
      throw err;
    });
  ready.set(createSql, running);
  return running;
}
