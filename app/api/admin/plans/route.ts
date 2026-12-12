import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-user";
import { grantPlan, listGrants, removeGrant } from "@/lib/plans/grants";
import { isPaidPlan } from "@/lib/plans/plans";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readBody(req: NextRequest): Promise<{ email: string; plan: unknown }> {
  const body = await req.json().catch(() => null);
  return { email: String(body?.email ?? "").trim().toLowerCase(), plan: body?.plan };
}

/** GET: the plans given for free (admin only). */
export async function GET() {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  return NextResponse.json({ grants: await listGrants() }, { headers: { "Cache-Control": "private, no-store" } });
}

/** POST { email, plan }: give someone a plan (admin only). */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  const { email, plan } = await readBody(req);
  if (!email || !isPaidPlan(plan)) {
    return NextResponse.json({ error: "Enter an email and choose a plan." }, { status: 400 });
  }
  if (!(await grantPlan({ email, plan }))) {
    return NextResponse.json(
      { error: "No account uses this email. Ask them to sign in once, then try again." },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true });
}

/** DELETE { email }: take a given plan back (admin only). */
export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin();
  if (admin instanceof NextResponse) return admin;
  const { email } = await readBody(req);
  if (!email) return NextResponse.json({ error: "Enter an email." }, { status: 400 });
  await removeGrant(email);
  return NextResponse.json({ ok: true });
}
