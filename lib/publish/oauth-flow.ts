// State and PKCE for an authorization-code sign-in: SERVER ONLY.

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { seal, unseal } from "@/lib/publish/sealed";

export const FLOW_TTL_SEC = 600;

const RANDOM_BYTES = 32;

interface Flow {
  state: string;
  verifier: string;
  userId: number;
  expiresAt: number;
}

export interface StartedFlow {
  state: string;
  /** PKCE S256 challenge for the verifier in the cookie. */
  challenge: string;
  /** Value for an httpOnly cookie that only `finishFlow` can read. */
  cookie: string;
}

export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function startFlow(userId: number, secret: string, now = Date.now()): StartedFlow {
  const state = randomBytes(RANDOM_BYTES).toString("base64url");
  const verifier = randomBytes(RANDOM_BYTES).toString("base64url");
  const flow: Flow = { state, verifier, userId, expiresAt: now + FLOW_TTL_SEC * 1000 };
  return { state, challenge: pkceChallenge(verifier), cookie: seal(flow, secret) };
}

/** Whether two secrets match, without leaking how much of them does. */
export function isSameSecret(received: string | null | undefined, expected: string | null | undefined): boolean {
  if (!received || !expected) return false;
  const [a, b] = [Buffer.from(received), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The PKCE verifier, or null when the answer doesn't belong to a sign-in this user started in this browser. */
export function finishFlow(
  { cookie, state, userId }: { cookie: string | undefined; state: string | null; userId: number },
  secret: string,
  now = Date.now(),
): string | null {
  const flow = cookie ? unseal<Flow>(cookie, secret) : null;
  if (!flow || flow.userId !== userId || flow.expiresAt <= now) return null;
  return isSameSecret(state, flow.state) ? flow.verifier : null;
}
