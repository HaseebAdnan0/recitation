"use client";

const FAILED = "Something went wrong. Try again.";

/** Call one of our own API routes. Throws with the message the server gave. */
export async function requestJson<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    cache: "no-store",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? FAILED);
  return data;
}

export const messageOf = (err: unknown) => (err instanceof Error ? err.message : FAILED);
