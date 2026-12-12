// Shared by client and server.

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

const EMAIL_PATTERN = /^[\x21-\x3f\x41-\x7e]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const MAX_EMAIL_CHARS = 254;

/** An address as accounts store it, or null when it isn't one. */
export function readEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= MAX_EMAIL_CHARS && EMAIL_PATTERN.test(email) ? email : null;
}

/** A seat's id from a web address, or null when it isn't one. */
export function readSeatId(value: string): number | null {
  const id = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(id) ? id : null;
}
