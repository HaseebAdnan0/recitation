import type { ReelOptions } from "@/lib/publish/reel";
import { putVideo, UploadCancelled } from "@/lib/publish/upload";

const POLL_MS = 5000;
const POLL_LIMIT = 120;
/** Checks in a row that may fail before giving up. */
const MAX_FAILED_CHECKS = 12;

async function post<T>(path: string, body: unknown, signal: AbortSignal): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? "Posting to Instagram failed. Try again.");
  return data as T;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new UploadCancelled());
    const timer = setTimeout(resolve, ms);
    const stop = () => {
      clearTimeout(timer);
      reject(new UploadCancelled());
    };
    signal.addEventListener("abort", stop, { once: true });
  });
}

export interface PostedReel {
  /** Each is null when Instagram did not give it. */
  mediaId: string | null;
  permalink: string | null;
}

/** Post a video as a reel to a connected account. */
export async function postToInstagram(
  accountId: string,
  file: Blob,
  reel: ReelOptions,
  options: {
    onProgress: (fraction: number) => void;
    onProcessing: () => void;
    signal: AbortSignal;
  },
): Promise<PostedReel> {
  const { signal } = options;
  const { key, putUrl } = await post<{ key: string; putUrl: string }>("/api/instagram/upload", { accountId }, signal);

  const { status } = await putVideo({ url: putUrl, file, onProgress: options.onProgress, signal });
  if (status >= 300) throw new Error("The upload failed. Try again.");

  options.onProcessing();
  const { containerId } = await post<{ containerId: string }>(
    "/api/instagram/publish",
    { accountId, key, ...reel },
    signal,
  );

  let failedChecks = 0;
  for (let i = 0; i < POLL_LIMIT; i++) {
    await wait(POLL_MS, signal);
    const state = await post<{ done: boolean; problem?: string } & Partial<PostedReel>>(
      "/api/instagram/status",
      { accountId, key, containerId },
      signal,
    );
    if (state.done) return { mediaId: state.mediaId ?? null, permalink: state.permalink ?? null };
    failedChecks = state.problem ? failedChecks + 1 : 0;
    if (failedChecks >= MAX_FAILED_CHECKS) {
      throw new Error(`${state.problem} Check your profile before posting again.`);
    }
  }
  throw new Error("Instagram is still processing the video. Check your profile before posting again.");
}
