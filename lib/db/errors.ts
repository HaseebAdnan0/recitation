/** Whether a write failed because a unique key already has that value. */
export function isDuplicateKey(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === "ER_DUP_ENTRY";
}
