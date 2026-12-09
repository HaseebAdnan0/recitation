import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { isR2Configured, deleteObject } from "@/lib/storage/r2";
import { getSessionUser } from "@/lib/auth/server";
import { getRecitationDetail, deleteRecitation } from "@/lib/community/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — one recitation with its timings, for opening in the Studio. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "The community is not set up on this server." }, { status: 503 });
  }
  const { id } = await params;
  const user = await getSessionUser();
  const detail = await getRecitationDetail(id, user?.id);
  if (!detail) {
    return NextResponse.json({ error: "Recitation not found." }, { status: 404 });
  }
  return NextResponse.json({ recitation: detail });
}

/** DELETE — remove a recitation (owner or admin), plus its R2 object. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "The community is not set up on this server." }, { status: 503 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to delete a recitation." }, { status: 401 });
  }
  const { id } = await params;
  const outcome = await deleteRecitation(id, user);
  if (outcome.status === "notfound") {
    return NextResponse.json({ error: "Recitation not found." }, { status: 404 });
  }
  if (outcome.status === "forbidden") {
    return NextResponse.json({ error: "You do not own this recitation." }, { status: 403 });
  }
  // Best-effort cleanup of the audio object; the row is already gone.
  if (isR2Configured()) {
    try {
      await deleteObject(outcome.audioKey);
    } catch (err) {
      console.error("R2 delete failed:", err);
    }
  }
  return NextResponse.json({ ok: true });
}
