import { createHash } from "node:crypto";

/** Hex digest: SERVER ONLY. */
export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}
