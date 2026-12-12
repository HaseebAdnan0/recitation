// Encryption of saved social tokens: SERVER ONLY.

import { seal, unseal } from "@/lib/publish/sealed";

const MIN_SECRET_LENGTH = 32;

export interface EncryptedTokens {
  tokens: string;
  keyVersion: number;
}

interface Envelope<T> {
  owner: string;
  tokens: T;
}

/** Secrets by key version, counting from 1. The newest one set encrypts; older ones still open what they encrypted. */
function secrets(): (string | undefined)[] {
  return [process.env.SOCIAL_TOKENS_KEY, process.env.SOCIAL_TOKENS_KEY_2].map((secret) =>
    secret && secret.length >= MIN_SECRET_LENGTH ? secret : undefined,
  );
}

export function canEncryptTokens(): boolean {
  return secrets().some(Boolean);
}

/** `owner` names the row the tokens belong to, so they cannot be opened from another one. */
export function encryptTokens(tokens: unknown, owner: string): EncryptedTokens {
  const index = secrets().findLastIndex(Boolean);
  const secret = secrets()[index];
  if (!secret) throw new Error("SOCIAL_TOKENS_KEY is not set.");
  return { tokens: seal({ owner, tokens } satisfies Envelope<unknown>, secret), keyVersion: index + 1 };
}

/** The tokens, or null when they were altered, moved from another row, or their key is gone. */
export function decryptTokens<T>({ tokens, keyVersion }: EncryptedTokens, owner: string): T | null {
  const secret = secrets()[keyVersion - 1];
  const envelope = secret ? unseal<Envelope<T>>(tokens, secret) : null;
  return envelope?.owner === owner ? envelope.tokens : null;
}
