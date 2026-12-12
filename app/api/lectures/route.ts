import { NextRequest, NextResponse } from "next/server";
import type { PassageIndex } from "@/lib/align/detect-passage";
import { getPassageIndex, getQuranText } from "@/lib/align/quran-text";
import { badRequest, chargeForAudio, readAudioPieces } from "@/lib/align/request";
import { transcribePieces } from "@/lib/align/transcribe";
import { requireUser } from "@/lib/auth/require-user";
import { isDbConfigured } from "@/lib/db/client";
import { buildCaptions, needsTranslation, type LectureCaption } from "@/lib/lectures/captions";
import { buildQuoteIndex, findQuotes, type QuoteIndex } from "@/lib/lectures/find-quotes";
import { translateCaptions } from "@/lib/lectures/translate";
import type { LectureResult } from "@/lib/lectures/types";
import { planAllows, planWith } from "@/lib/plans/plans";
import { getTranslation } from "@/lib/quran/api";
import { languageLabel } from "@/lib/quran/languages";

export const runtime = "nodejs";
export const maxDuration = 300;

const TRANSLATION_FAILED = "The translation failed, so its minutes were given back. The captions are ready.";

let quoteIndex: { phrases: PassageIndex; index: QuoteIndex } | null = null;

async function getQuoteIndex(): Promise<QuoteIndex> {
  const [phrases, verses] = await Promise.all([getPassageIndex(), getQuranText()]);
  if (quoteIndex?.phrases !== phrases) quoteIndex = { phrases, index: buildQuoteIndex(phrases, verses) };
  return quoteIndex.index;
}

const logRefundFailure = (err: unknown) => console.error("Refunding AI time failed", err);

/** The language of the published translation asked for, or null for Arabic only. */
function translationLanguage(field: FormDataEntryValue | null): string | null | undefined {
  if (field === null || field === "") return null;
  const translation = getTranslation(Number(field));
  return translation ? languageLabel(translation.languageName) : undefined;
}

/**
 * POST multipart/form-data { audio, offsetMs, translationId }: timed captions of
 * an Arabic talk, with ordinary speech translated into the language of
 * `translationId` when given. Translating counts the talk's minutes a second time.
 */
export async function POST(req: NextRequest) {
  const user = isDbConfigured() ? await requireUser("Sign in to caption a lecture.") : null;
  if (user instanceof NextResponse) return user;
  if (user && !planAllows(user.plan, "lectureCaptions")) {
    return NextResponse.json(
      { error: `Lecture captions need the ${planWith("lectureCaptions").name} plan.` },
      { status: 403 },
    );
  }

  const keys = { openRouter: process.env.OPENROUTER_API_KEY, assemblyAi: process.env.ASSEMBLYAI_API_KEY };
  const form = await req.formData().catch(() => null);
  if (!form) return badRequest("Expected multipart/form-data");
  const language = translationLanguage(form.get("translationId"));
  if (language === undefined) return badRequest("Choose a translation from the list.");
  if (!(keys.openRouter || keys.assemblyAi) || (language && !keys.openRouter)) {
    return NextResponse.json({ error: "Lecture captions are not set up on this server." }, { status: 503 });
  }
  const pieces = readAudioPieces(form);
  if (pieces instanceof NextResponse) return pieces;

  const audio = pieces.map((piece) => piece.audio);
  const refundSpeech = await chargeForAudio(user?.id ?? null, audio);
  if (refundSpeech instanceof NextResponse) return refundSpeech;
  const refundTranslation = language ? await chargeForAudio(user?.id ?? null, audio) : null;
  if (refundTranslation instanceof NextResponse) {
    await refundSpeech().catch(logRefundFailure);
    return refundTranslation;
  }

  let captions: LectureCaption[];
  try {
    const [{ words }, index] = await Promise.all([transcribePieces(pieces, keys), getQuoteIndex()]);
    if (words.length === 0) throw new Error("no speech was found");
    captions = buildCaptions(words, findQuotes(words, index));
  } catch (err) {
    await Promise.all([refundSpeech(), refundTranslation?.()]).catch(logRefundFailure);
    const reason = err instanceof Error ? ` (${err.message})` : "";
    return NextResponse.json({ error: `Captioning failed${reason}. Try again.` }, { status: 502 });
  }

  const result: LectureResult = { captions, isTranslated: false };
  if (refundTranslation && language && keys.openRouter) {
    try {
      if (!captions.some(needsTranslation)) await refundTranslation();
      else {
        result.captions = await translateCaptions(captions, language, keys.openRouter);
        result.isTranslated = true;
      }
    } catch (err) {
      console.error("lectures translation failed:", err instanceof Error ? err.message : "unknown error");
      await refundTranslation().catch(logRefundFailure);
      result.warning = TRANSLATION_FAILED;
    }
  }
  return NextResponse.json(result);
}
