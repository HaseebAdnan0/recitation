import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SEC = 30;

function equalHex(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Check a `Paddle-Signature` header ("ts=...;h1=...") against the exact body
 * received. While a secret is being rotated Paddle sends several h1 values.
 */
export function isPaddleSignatureValid(
  header: string | null,
  rawBody: string,
  secret: string,
  nowMs: number = Date.now(),
): boolean {
  const parts = (header ?? "").split(";").map((part) => part.trim());
  const valuesOf = (key: string) =>
    parts.filter((part) => part.startsWith(`${key}=`)).map((part) => part.slice(key.length + 1));

  const [timestamp] = valuesOf("ts");
  if (!timestamp || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > MAX_AGE_SEC) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}:${rawBody}`).digest("hex");
  return valuesOf("h1").some((signature) => equalHex(signature, expected));
}
