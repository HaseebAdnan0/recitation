// ─────────────────────────────────────────────────────────────────────────
// AssemblyAI (open ASR) client — SERVER ONLY. Never import from client code.
//
// Flow:
//   1. POST /v2/upload  (raw audio bytes)            → { upload_url }
//   2. POST /v2/transcript { audio_url, ...language settings } → { id }
//   3. Poll GET /v2/transcript/{id} every ~3s until status === "completed"
//      (throws on "error"). Map words[] → AlignmentWord[].
// ─────────────────────────────────────────────────────────────────────────

import { LECTURE_LANGUAGES } from "@/lib/lectures/languages";
import type { AlignmentWord } from "@/lib/types";

const API_BASE = "https://api.assemblyai.com/v2";
const POLL_INTERVAL_MS = 3000;
/** Safety cap so a stuck job can't poll forever (~10 minutes). */
const MAX_POLLS = 200;
/** Network-level retry budget per request (handles transient "fetch failed"). */
const FETCH_ATTEMPTS = 4;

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
 * `fetch` with retry + per-attempt timeout. AssemblyAI calls (especially the
 * upload) intermittently fail at the network layer — Node's undici surfaces this
 * as a bare `TypeError: fetch failed` (DNS hiccup, connection reset, TLS stall).
 * A single transient blip used to fail the whole auto-detect; here we retry such
 * failures (and 5xx/429) with exponential backoff so it succeeds on its own.
 *
 * Bodies are ArrayBuffer/Blob/string (never one-shot streams), so re-sending the
 * same `init` across attempts is safe.
 */
async function fetchWithRetry(
  url: string,
  init: RequestInit,
  opts: { label: string; timeoutMs: number },
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < FETCH_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(opts.timeoutMs),
      });
      // Retry transient server-side failures; return everything else (incl. 4xx,
      // which the caller turns into a precise error message).
      if (res.status >= 500 || res.status === 429) {
        lastErr = new Error(`${opts.label} HTTP ${res.status}`);
      } else {
        return res;
      }
    } catch (err) {
      // Network-level failure or per-attempt timeout — retryable.
      lastErr = err;
    }
    if (attempt < FETCH_ATTEMPTS - 1) {
      await sleep(400 * 2 ** attempt); // 400ms, 800ms, 1600ms
    }
  }
  const reason = lastErr instanceof Error ? lastErr.message : String(lastErr);
  throw new Error(`${opts.label} failed after ${FETCH_ATTEMPTS} attempts (${reason})`);
}

/** How a transcript is asked for. `language_codes` follows a speaker who switches between them. */
type LanguageSettings = { language_code: string } | { language_codes: readonly string[]; speech_models: readonly string[] };

const RECITATION: LanguageSettings = { language_code: "ar" };
const LECTURE: LanguageSettings = { language_codes: LECTURE_LANGUAGES, speech_models: ["assemblyai-stt-3-7"] };

/** Transcribe an Arabic recitation into timed words. */
export const transcribeArabic = (audio: ArrayBuffer, apiKey: string) => transcribe(audio, apiKey, RECITATION);

/** Transcribe a talk in Arabic, English, Urdu or a mix of them into timed words. */
export const transcribeLecture = (audio: ArrayBuffer, apiKey: string) => transcribe(audio, apiKey, LECTURE);

/**
 * Transcribe an audio clip and return word-level timings.
 *
 * @param audio   Raw audio (ArrayBuffer | Blob | Buffer).
 * @param apiKey  AssemblyAI API key (passed via the route from process.env).
 * @param onPoll  Optional callback invoked with the latest status on each poll.
 * @throws on upload failure, transcript-creation failure, or "error" status.
 */
async function transcribe(
  audio: ArrayBuffer | Blob | Buffer,
  apiKey: string,
  languages: LanguageSettings,
  onPoll?: (status: string) => void,
): Promise<AlignmentWord[]> {
  if (!apiKey) throw new Error("AssemblyAI API key is required");

  // ── 1. Upload raw bytes. ──
  const uploadRes = await fetchWithRetry(
    `${API_BASE}/upload`,
    {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/octet-stream",
      },
      body: toBytes(audio),
    },
    { label: "AssemblyAI upload", timeoutMs: 120_000 },
  );
  if (!uploadRes.ok) {
    throw new Error(
      `AssemblyAI upload failed: ${uploadRes.status} ${uploadRes.statusText}`,
    );
  }
  const { upload_url } = (await uploadRes.json()) as UploadResponse;
  if (!upload_url) throw new Error("AssemblyAI upload returned no upload_url");

  // ── 2. Create the transcript job. ──
  const createRes = await fetchWithRetry(
    `${API_BASE}/transcript`,
    {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ audio_url: upload_url, ...languages }),
    },
    { label: "AssemblyAI transcript creation", timeoutMs: 30_000 },
  );
  if (!createRes.ok) {
    throw new Error(
      `AssemblyAI transcript creation failed: ${createRes.status} ${createRes.statusText}`,
    );
  }
  const created = (await createRes.json()) as TranscriptResponse;
  if (!created.id) throw new Error("AssemblyAI transcript returned no id");

  // ── 3. Poll until completed. ──
  for (let attempt = 0; attempt < MAX_POLLS; attempt++) {
    const pollRes = await fetchWithRetry(
      `${API_BASE}/transcript/${created.id}`,
      { headers: { Authorization: apiKey } },
      { label: "AssemblyAI poll", timeoutMs: 30_000 },
    );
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
