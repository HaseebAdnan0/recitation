import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/server";
import { insertReport } from "@/lib/community/server";
import { REPORT_REASONS, REPORT_DETAILS_MAX } from "@/lib/community/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_REASONS = new Set<string>(REPORT_REASONS.map((r) => r.value));

/** POST { reason, details? } — flag a recitation for moderator review. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "The community is not set up on this server." }, { status: 503 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to report." }, { status: 401 });
  }

  let reason = "";
  let details: string | null = null;
  try {
    const body = await req.json();
    reason = String(body?.reason ?? "");
    const d = body?.details != null ? String(body.details).trim() : "";
    details = d ? d.slice(0, REPORT_DETAILS_MAX) : null;
  } catch {
    return NextResponse.json({ error: "Invalid request. Reload the page and try again." }, { status: 400 });
  }

  if (!VALID_REASONS.has(reason)) {
    return NextResponse.json({ error: "Choose a reason." }, { status: 400 });
  }

  const { id } = await params;
  const ok = await insertReport({
    recitationId: id,
    reporterUserId: user.id,
    reason,
    details,
  });
  if (!ok) {
    return NextResponse.json({ error: "Recitation not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
