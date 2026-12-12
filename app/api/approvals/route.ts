import { NextResponse } from "next/server";
import { createApproval, ownApprovals } from "@/lib/approval/server";
import { readNewApproval } from "@/lib/approval/types";
import { requireUser } from "@/lib/auth/require-user";
import { planAllows, planWith } from "@/lib/plans/plans";

export const runtime = "nodejs";

const SIGN_IN_MESSAGE = "Sign in to make an approval link.";

/** GET /api/approvals: the user's approval links and what clients decided. */
export async function GET() {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  return NextResponse.json(
    { approvals: await ownApprovals(user.id) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/** POST {title, month, startsAt, endsAt}: make a link to a month of planned videos. */
export async function POST(req: Request) {
  const user = await requireUser(SIGN_IN_MESSAGE);
  if (user instanceof NextResponse) return user;
  if (!planAllows(user.plan, "clientApproval")) {
    return NextResponse.json(
      { error: `Client approval needs the ${planWith("clientApproval").name} plan.` },
      { status: 403 },
    );
  }
  const input = readNewApproval(await req.json().catch(() => null));
  if (!input) return NextResponse.json({ error: "Enter a name and a month." }, { status: 400 });
  const created = await createApproval(user.id, input);
  return created
    ? NextResponse.json({ id: created.id, path: `/approval/${created.token}` })
    : NextResponse.json({ error: "You have too many approval links. Delete one first." }, { status: 409 });
}
