/** Whether a write failed because a unique key already has that value. */
export function isDuplicateKey(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === "ER_DUP_ENTRY";
}

/** Whether a query failed because its table was never made. */
export function isMissingTable(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === "ER_NO_SUCH_TABLE";
}
