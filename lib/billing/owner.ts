// Ties a Paddle purchase to one of our accounts. Anyone can open a Paddle
// checkout with custom data of their choosing, so the user id is signed.

import { createHmac, timingSafeEqual } from "node:crypto";

export interface OwnerData {
  user_id: string;
  signature: string;
}

function sign(userId: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`ayahtv-subscription-owner:${userId}`).digest();
}

export function ownerData(userId: number, secret: string): OwnerData {
  const id = String(userId);
  return { user_id: id, signature: sign(id, secret).toString("hex") };
}

/** The user id in a purchase's custom data, or null unless we signed it. */
export function readOwner(customData: unknown, secret: string): number | null {
  const { user_id: id, signature } = (customData ?? {}) as Partial<Record<keyof OwnerData, unknown>>;
  if (typeof id !== "string" || typeof signature !== "string" || !/^[1-9]\d*$/.test(id)) return null;
  const given = Buffer.from(signature, "hex");
  const expected = sign(id, secret);
  return given.length === expected.length && timingSafeEqual(given, expected) ? Number(id) : null;
}
