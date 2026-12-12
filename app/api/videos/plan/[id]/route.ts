import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { deletePlanItem, readPlanItemOf, updatePlanItem } from "@/lib/content-plan/plan-items";
import { readPlanItem, readPlanStatus } from "@/lib/content-plan/read-input";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to plan videos.";

interface Context {
  params: Promise<{ id: string }>;
}

const notFound = () => NextResponse.json({ error: "Planned video not found." }, { status: 404 });

/** PATCH: change some of a planned video's details. */
export async function PATCH(req: NextRequest, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  const current = await readPlanItemOf(user.id, (await params).id);
  if (!current) return notFound();
  const wanted = { ...current, ...(await req.json().catch(() => null)) };
  const details = readPlanItem(wanted);
  const status = readPlanStatus(wanted.status);
  if (!details || !status) {
    return NextResponse.json({ error: "Check the title, ayahs, platforms and time." }, { status: 400 });
  }
  const item = { ...current, ...details, status };
  await updatePlanItem(user.id, item);
  return NextResponse.json({ item });
}

export async function DELETE(_req: Request, { params }: Context) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  return (await deletePlanItem(user.id, (await params).id)) ? NextResponse.json({ ok: true }) : notFound();
}
