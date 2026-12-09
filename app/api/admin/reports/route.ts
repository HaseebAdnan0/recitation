import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { getSessionUser } from "@/lib/auth/server";
import { listOpenReports } from "@/lib/community/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — open moderation reports (admin only). */
export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ reports: [] });
  }
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "This page is for administrators." }, { status: 403 });
  }
  const reports = await listOpenReports();
  return NextResponse.json({ reports });
}
