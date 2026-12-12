// Reading and charging for the audio of a transcription request: SERVER ONLY.

import { NextResponse } from "next/server";
import type { AudioPiece } from "@/lib/align/transcribe";
import { audioSeconds } from "@/lib/usage/audio-length";
import { quotaMessage } from "@/lib/usage/limits";
import { reserveAiTime } from "@/lib/usage/server";

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

/** The recording's pieces (`audio`, `offsetMs`), or the refusal to send. */
export function readAudioPieces(form: FormData): AudioPiece[] | NextResponse {
  const audio = form.getAll("audio");
  const offsets = form.getAll("offsetMs").map(Number);
  if (audio.length === 0 || !audio.every((piece) => piece instanceof File)) return badRequest("Add an audio file.");
  if (audio.length > 1 && (offsets.length !== audio.length || !offsets.every((o) => Number.isFinite(o) && o >= 0))) {
    return badRequest("Each audio piece needs its start time.");
  }
  return audio.map((piece, i) => ({ audio: piece as File, offsetMs: offsets[i] ?? 0 }));
}

const NO_CHARGE = async () => {};

type Charge = (() => Promise<void>) | NextResponse;

/** Count seconds of audio against the user's month. Returns how to undo that, or the refusal to send. */
export async function chargeForSeconds(userId: number | null, seconds: number): Promise<Charge> {
  if (userId === null) return NO_CHARGE;
  const reservation = await reserveAiTime(userId, seconds);
  if (reservation.ok) return reservation.refund;
  const { remainingMinutes, limitMinutes, isShared } = reservation;
  return NextResponse.json({ error: quotaMessage(remainingMinutes, limitMinutes, isShared) }, { status: 429 });
}

/** Count this audio against the user's month. Returns how to undo that, or the refusal to send. */
export async function chargeForAudio(userId: number | null, files: Blob[]): Promise<Charge> {
  if (userId === null) return NO_CHARGE;
  let seconds: number;
  try {
    seconds = await audioSeconds(files);
  } catch {
    return badRequest("This audio could not be read. Choose another file.");
  }
  return chargeForSeconds(userId, seconds);
}
