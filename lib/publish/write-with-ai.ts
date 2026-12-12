import type { PostSubject, WrittenPost } from "@/lib/publish/post-text";

const FAILED = "Writing with AI failed. Try again.";

/** Ask the server to write a post about these ayahs. */
export async function writeWithAi(subject: PostSubject, signal: AbortSignal): Promise<WrittenPost> {
  const res = await fetch("/api/publish/caption", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subject),
    signal,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? FAILED);
  return data;
}
