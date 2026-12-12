import { NextResponse } from "next/server";
import { adminOverview } from "@/lib/admin/server";
import { requireAdmin } from "@/lib/auth/require-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET: the counts on the admin overview (admin only). */
export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  return NextResponse.json(await adminOverview(), { headers: { "Cache-Control": "private, no-store" } });
}
