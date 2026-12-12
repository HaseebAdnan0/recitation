// Shared by client and server.

import { isValidEmail } from "@/lib/auth/email";

export interface TeamSeat {
  id: number;
  email: string;
  /** False while the invitation waits for an answer. */
  joined: boolean;
}

export interface TeamOverview {
  /** The team this user pays for. Null when they have no Team plan and nobody on one. */
  owned: {
    /** False once the Team plan has ended. */
    active: boolean;
    /** People besides the owner. */
    maxSeats: number;
    seats: TeamSeat[];
  } | null;
  /** The team this user joined. */
  membership: { ownerEmail: string; active: boolean } | null;
  invitations: Array<{ id: number; ownerEmail: string }>;
}

/** An address as accounts store it, or null when it isn't one. */
export function readEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return isValidEmail(email) ? email : null;
}

/** A seat's id from a web address, or null when it isn't one. */
export function readSeatId(value: string): number | null {
  const id = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(id) ? id : null;
}
