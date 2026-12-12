import { NextRequest, NextResponse } from "next/server";
import { badRequest } from "@/lib/align/request";
import { requireUser } from "@/lib/auth/require-user";
import { isDbConfigured } from "@/lib/db/client";
import { refundExport, reserveExport } from "@/lib/usage/exports";
import { exportQuotaMessage } from "@/lib/usage/limits";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to export a video.";

/** POST /api/exports {seconds}: count a video about to be made. Returns the id that gives its time back. */
export async function POST(req: NextRequest) {
  // Without a database there are no accounts to count against, as in local development.
  if (!isDbConfigured()) return NextResponse.json({ exportId: null });
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;

  const body = (await req.json().catch(() => null)) as { seconds?: unknown } | null;
  const seconds = body?.seconds;
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return badRequest("Expected the video's length.");

  const reservation = await reserveExport(user, seconds);
  if (reservation.ok) return NextResponse.json({ exportId: reservation.exportId });
  const { remainingMinutes, limitMinutes } = reservation;
  return NextResponse.json({ error: exportQuotaMessage(remainingMinutes, limitMinutes) }, { status: 429 });
}

/** DELETE /api/exports?id=: give back the time of a video that failed or was cancelled. */
export async function DELETE(req: NextRequest) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const exportId = req.nextUrl.searchParams.get("id");
  if (!exportId) return badRequest("Expected the export's id.");
  await refundExport(user.id, exportId);
  return NextResponse.json({ ok: true });
}
