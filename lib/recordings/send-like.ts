import type { RecordingLike } from "@/lib/recordings/types";

export const NO_LIKES: RecordingLike = { count: 0, mine: false };
export const LIKE_ERROR = "Your like was not saved. Try again.";

/** What a like becomes when the viewer presses the button. */
export function toggledLike({ count, mine }: RecordingLike): RecordingLike {
  return { count: count + (mine ? -1 : 1), mine: !mine };
}

/** Save whether the viewer likes a recording or reciter. */
export async function sendLike(id: string, liked: boolean): Promise<RecordingLike> {
  const res = await fetch("/api/recordings/like", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, liked }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as RecordingLike;
}
