// Transcribe a recitation sent as overlapping pieces. SERVER ONLY.
// Each piece goes to OpenRouter (Cohere Transcribe 2 Nano) first and falls back
// to AssemblyAI. The pieces' words are shifted onto the recording's timeline
// and joined, each overlap split down its middle so no word is counted twice.

import type { AlignmentResult, AlignmentWord } from "@/lib/types";
import { transcribeArabic, transcribeLecture } from "@/lib/align/assemblyai";
import { transcribeArabicOpenRouter } from "@/lib/align/openrouter";
import { PIECE_OVERLAP_MS } from "@/lib/align/pieces";

export interface AudioPiece {
  audio: File;
  /** Where the piece starts in the full recording. */
  offsetMs: number;
}

export interface TranscriptionKeys {
  openRouter?: string;
  assemblyAi?: string;
}

export type TranscriptionProvider = Exclude<AlignmentResult["provider"], "mock">;

interface PieceWords {
  offsetMs: number;
  words: AlignmentWord[];
}

/**
 * Join pieces' words into one timeline. Neighbouring pieces overlap by
 * `PIECE_OVERLAP_MS`; the boundary sits halfway through the overlap, so the
 * earlier piece keeps the words starting before it and the later piece the rest.
 */
export function mergePieceWords(pieces: PieceWords[]): AlignmentWord[] {
  const ordered = [...pieces].sort((a, b) => a.offsetMs - b.offsetMs);
  const boundaries = ordered.map((piece) => piece.offsetMs + PIECE_OVERLAP_MS / 2);
  return ordered.flatMap((piece, i) => {
    const from = i === 0 ? -Infinity : boundaries[i];
    const until = i + 1 < ordered.length ? boundaries[i + 1] : Infinity;
    return piece.words
      .map((w) => ({ ...w, startMs: w.startMs + piece.offsetMs, endMs: w.endMs + piece.offsetMs }))
      .filter((w) => w.startMs >= from && w.startMs < until);
  });
}

async function transcribePiece(
  audio: File,
  keys: TranscriptionKeys,
): Promise<{ words: AlignmentWord[]; provider: TranscriptionProvider }> {
  if (keys.openRouter) {
    try {
      return { words: await transcribeArabicOpenRouter(audio, keys.openRouter), provider: "openrouter" };
    } catch (err) {
      if (!keys.assemblyAi) throw err;
    }
  }
  if (!keys.assemblyAi) throw new Error("No transcription service is set up");
  return { words: await transcribeArabic(await audio.arrayBuffer(), keys.assemblyAi), provider: "assemblyai" };
}

/** Transcribe every piece in parallel and join the words on one timeline. */
export async function transcribePieces(
  pieces: AudioPiece[],
  keys: TranscriptionKeys,
): Promise<{ words: AlignmentWord[]; provider: TranscriptionProvider }> {
  const results = await Promise.all(pieces.map((piece) => transcribePiece(piece.audio, keys)));
  return {
    words: mergePieceWords(results.map((result, i) => ({ offsetMs: pieces[i].offsetMs, words: result.words }))),
    provider: results.some((r) => r.provider === "assemblyai") ? "assemblyai" : "openrouter",
  };
}

/**
 * Transcribe a talk's pieces. Only AssemblyAI: Cohere Transcribe 2 Nano has no
 * Urdu, and hears one language a request, so it would miss ayahs in an English talk.
 */
export async function transcribeLecturePieces(pieces: AudioPiece[], apiKey: string): Promise<AlignmentWord[]> {
  const results = await Promise.all(pieces.map(async ({ audio }) => transcribeLecture(await audio.arrayBuffer(), apiKey)));
  return mergePieceWords(results.map((words, i) => ({ offsetMs: pieces[i].offsetMs, words })));
}
