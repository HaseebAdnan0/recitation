// ─────────────────────────────────────────────────────────────────────────
// AssemblyAI (open ASR) client — SERVER ONLY. Never import from client code.
//
// Flow:
//   1. POST /v2/upload  (raw audio bytes)            → { upload_url }
//   2. POST /v2/transcript { audio_url, language_code:"ar" } → { id }
//   3. Poll GET /v2/transcript/{id} every ~3s until status === "completed"
//      (throws on "error"). Map words[] → AlignmentWord[].
// ─────────────────────────────────────────────────────────────────────────

import type { AlignmentWord } from "@/lib/types";

const API_BASE = "https://api.assemblyai.com/v2";
const POLL_INTERVAL_MS = 3000;
/** Safety cap so a stuck job can't poll forever (~10 minutes). */
const MAX_POLLS = 200;

interface UploadResponse {
  upload_url: string;
}

interface AssemblyWord {
  text: string;
  start: number; // ms
  end: number; // ms
  confidence: number;
}

interface TranscriptResponse {
  id: string;
  status: "queued" | "processing" | "completed" | "error";
  error?: string;
  words?: AssemblyWord[];
}

function toBytes(audio: ArrayBuffer | Blob | Buffer): BodyInit {
  // Blob is uploadable directly; ArrayBuffer/Buffer are valid BodyInit too.
  if (audio instanceof Blob) return audio;
  return audio as unknown as BodyInit;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Transcribe an Arabic audio clip and return word-level timings.
 *
 * @param audio   Raw audio (ArrayBuffer | Blob | Buffer).
 * @param apiKey  AssemblyAI API key (passed via the route from process.env).
 * @param onPoll  Optional callback invoked with the latest status on each poll.
 * @throws on upload failure, transcript-creation failure, or "error" status.
 */
export async function transcribeArabic(
  audio: ArrayBuffer | Blob | Buffer,
  apiKey: string,
  onPoll?: (status: string) => void,
): Promise<AlignmentWord[]> {
  if (!apiKey) throw new Error("AssemblyAI API key is required");

  // ── 1. Upload raw bytes. ──
  const uploadRes = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/octet-stream",
    },
    body: toBytes(audio),
  });
  if (!uploadRes.ok) {
    throw new Error(
      `AssemblyAI upload failed: ${uploadRes.status} ${uploadRes.statusText}`,
    );
  }
  const { upload_url } = (await uploadRes.json()) as UploadResponse;
  if (!upload_url) throw new Error("AssemblyAI upload returned no upload_url");

  // ── 2. Create the transcript job. ──
  const createRes = await fetch(`${API_BASE}/transcript`, {
    method: "POST",
    headers: {
      Authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ audio_url: upload_url, language_code: "ar" }),
  });
  if (!createRes.ok) {
    throw new Error(
      `AssemblyAI transcript creation failed: ${createRes.status} ${createRes.statusText}`,
    );
  }
  const created = (await createRes.json()) as TranscriptResponse;
  if (!created.id) throw new Error("AssemblyAI transcript returned no id");

  // ── 3. Poll until completed. ──
  for (let attempt = 0; attempt < MAX_POLLS; attempt++) {
    const pollRes = await fetch(`${API_BASE}/transcript/${created.id}`, {
      headers: { Authorization: apiKey },
    });
    if (!pollRes.ok) {
      throw new Error(
        `AssemblyAI poll failed: ${pollRes.status} ${pollRes.statusText}`,
      );
    }
    const data = (await pollRes.json()) as TranscriptResponse;
    onPoll?.(data.status);

    if (data.status === "completed") {
      const words = data.words ?? [];
      return words.map((w) => ({
        text: w.text,
        startMs: w.start,
        endMs: w.end,
        confidence: w.confidence,
      }));
    }
    if (data.status === "error") {
      throw new Error(`AssemblyAI transcription error: ${data.error ?? "unknown"}`);
    }
    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error("AssemblyAI transcription timed out");
}
