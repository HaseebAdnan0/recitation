import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { listProjects } from "@/lib/projects/server";

export const runtime = "nodejs";

/** GET /api/projects: the signed-in user's saved Studio projects, newest first. */
export async function GET() {
  const user = await requireUser("Sign in to see your projects.");
  if (user instanceof NextResponse) return user;
  return NextResponse.json(
    { projects: await listProjects(user.id) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
