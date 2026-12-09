import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/server";
import { resolveReport } from "@/lib/community/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — dismiss a report without deleting the recitation (admin only). */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "The community is not set up on this server." }, { status: 503 });
  }
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Resolving reports needs an admin account." }, { status: 403 });
  }
  const { id } = await params;
  const reportId = Number(id);
  if (!Number.isInteger(reportId)) {
    return NextResponse.json({ error: "Invalid report ID." }, { status: 400 });
  }
  const ok = await resolveReport(reportId);
  if (!ok) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
