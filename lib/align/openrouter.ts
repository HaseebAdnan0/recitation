// OpenRouter speech-to-text client (Cohere Transcribe 2 Nano). SERVER ONLY.
// One JSON request per audio file, answered with word timings in seconds.

import type { AlignmentWord } from "@/lib/types";

const ENDPOINT = "https://openrouter.ai/api/v1/audio/transcriptions";
const MODEL = "cohere/transcribe-2-nano";
const TIMEOUT_MS = 180_000;
const ATTEMPTS = 3;
const RETRY_BASE_MS = 1000;

/** Audio formats OpenRouter accepts, keyed by MIME type. */
const FORMAT_BY_TYPE: Record<string, string> = {
  "audio/ogg": "ogg",
  "audio/opus": "ogg",
  "audio/webm": "webm",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/flac": "flac",
};

interface TranscriptionWord {
  word: string;
  start: number;
  end: number;
  confidence?: number;
}

interface TranscriptionResponse {
  words?: TranscriptionWord[];
}

function audioFormat(audio: File): string {
  const byType = FORMAT_BY_TYPE[audio.type];
  if (byType) return byType;
  const extension = audio.name.split(".").pop()?.toLowerCase() ?? "";
  return Object.values(FORMAT_BY_TYPE).includes(extension) ? extension : "mp3";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function post(body: string, apiKey: string): Promise<TranscriptionResponse> {
  let lastError = "";
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt > 0) await sleep(RETRY_BASE_MS * 2 ** attempt);
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return (await res.json()) as TranscriptionResponse;
      lastError = `OpenRouter HTTP ${res.status}`;
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(lastError || "OpenRouter request failed");
}

/** Transcribe Arabic recitation audio into timed words. */
export async function transcribeArabicOpenRouter(audio: File, apiKey: string): Promise<AlignmentWord[]> {
  const body = JSON.stringify({
    model: MODEL,
    input_audio: { data: Buffer.from(await audio.arrayBuffer()).toString("base64"), format: audioFormat(audio) },
    language: "ar",
    response_format: "verbose_json",
    timestamp_granularities: ["word"],
  });
  const { words } = await post(body, apiKey);
  if (!words) throw new Error("OpenRouter returned no word timings");
  return words.map((w) => ({
    text: w.word,
    startMs: Math.round(w.start * 1000),
    endMs: Math.round(w.end * 1000),
    confidence: w.confidence,
  }));
}
